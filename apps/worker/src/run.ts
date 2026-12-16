import { setTimeout as sleep } from 'node:timers/promises'
import { eq } from 'drizzle-orm'
import { hash, runs, stepRuns, capped, redact, type Job } from '@trigloop/db'
import { executePrepared, prepare, triggerPayload, type Runtime } from '@trigloop/engine'
import type { Values } from '@trigloop/schema'

export type WorkerOptions = {
  sleep?: (ms: number) => Promise<unknown>
  afterCall?: (stepId: string) => void
}
export async function runWorkflow(
  ctx: Runtime,
  job: Job,
  signal: AbortSignal,
  options: WorkerOptions = {},
) {
  const { store } = ctx,
    { db, queue } = store
  const workspaceId = String(job.payload.workspaceId),
    runId = String(job.payload.runId)
  const guarded = <T>(fn: () => T) =>
    store.atomic(() => {
      if (!queue.heartbeat(job.id, job.leasedBy!)) throw Error('Lease lost')
      return fn()
    })
  const run = store.run(workspaceId, runId)
  if (!run || run.finishedAt) return
  const update = (patch: Partial<typeof run>) =>
    db.update(runs).set(patch).where(eq(runs.id, runId)).run()
  guarded(() => update({ status: 'running', startedAt: run.startedAt ?? Date.now() }))
  const steps: Values = Object.create(null),
    scope = { trigger: triggerPayload(store, run.triggerEventId), steps }
  const history = store.steps(workspaceId, runId)
  for (const s of history) if (s.status === 'success') steps[s.stepId] = { output: s.output }
  for (let i = run.resumeStepIndex; i < run.definition.steps.length; i++) {
    const step = run.definition.steps[i],
      spec = ctx.registry.getOperation(step.integrationId, step.operationKey)
    let previous = history.findLast((s) => s.stepId === step.id)
    const http = spec?.kind === 'http' ? spec.operation : undefined
    if (previous?.status === 'running' && !spec?.agent?.idempotent && !http?.idempotencyKeyHeader) {
      const error = { message: 'Worker stopped during the call; the request may have been sent' }
      const rowId = previous.id
      guarded(() => {
        db.update(stepRuns)
          .set({ status: 'unknown', error, finishedAt: Date.now() })
          .where(eq(stepRuns.id, rowId))
          .run()
        update({ status: 'failed', error, finishedAt: Date.now() })
      })
      return
    }
    const idempotencyKey = hash(runId + ':' + step.id)
    for (;;) {
      const args = prepare(ctx, workspaceId, step, scope)
      const attempt =
        previous?.status === 'running' ? previous.attempt : (previous?.attempt ?? 0) + 1
      const row = guarded(() =>
        previous?.status === 'running'
          ? previous
          : db
              .insert(stepRuns)
              .values({
                runId,
                stepId: step.id,
                integrationId: step.integrationId,
                operationKey: step.operationKey,
                attempt,
                idempotencyKey,
                status: 'running',
                input: capped(redact(args.inputs, args.connection)),
              })
              .returning()
              .get(),
      )
      const result = await executePrepared(args, 'run', signal, idempotencyKey)
      options.afterCall?.(step.id)
      const finishedAt = Date.now()
      const retry =
        result.kind === 'error' && result.retryable && attempt < (http?.retry?.maxAttempts ?? 3)
      const wait =
        retry && result.kind === 'error'
          ? Math.max(1000 * 4 ** Math.min(attempt - 1, 2), result.retryAfterMs)
          : 0
      const pauseUntil =
        result.kind === 'ok' ? result.resumeAt : wait > 30000 ? finishedAt + wait : undefined
      const output = result.kind === 'ok' ? capped(result.output) : undefined
      previous = guarded(() => {
        const entry = db
          .update(stepRuns)
          .set({
            finishedAt,
            warnings: result.warnings,
            status:
              result.kind === 'error' ? 'failed' : result.kind === 'ok' ? 'success' : 'filtered',
            raw: 'raw' in result ? capped(result.raw) : undefined,
            output,
            error: result.kind === 'error' ? result.error : undefined,
          })
          .where(eq(stepRuns.id, row.id))
          .returning()
          .get()
        if (result.kind === 'error') {
          if (!retry) update({ status: 'failed', error: result.error, finishedAt })
        } else if (result.kind === 'filtered')
          update({ status: 'filtered', finishedAt, resumeStepIndex: i + 1 })
        else update({ resumeStepIndex: i + 1 })
        if (pauseUntil) {
          update({ status: 'queued' })
          if (!queue.defer(job.id, job.leasedBy!, pauseUntil)) throw Error('Lease lost')
        }
        return entry
      })
      if (pauseUntil) return
      if (retry) {
        await (options.sleep ?? sleep)(wait)
        continue
      }
      if (result.kind !== 'ok') return
      steps[step.id] = { output }
      break
    }
  }
  guarded(() => update({ status: 'success', finishedAt: Date.now() }))
}
