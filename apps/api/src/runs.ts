import { z } from 'zod'
import { and, desc, eq, lt } from 'drizzle-orm'
import { hash, jobs, runs, redact, capped, id, type Workflow } from '@trigloop/db'
import { executePrepared, prepare, triggerPayload, enqueueRun } from '@trigloop/engine'
import type { Values } from '@trigloop/schema'
import { type Context, ApiError, invalid, meta, params, name, need, workspace } from './context'
import { ask } from './requests'
import { checkDefinition, recover } from './workflows'

export class TestOutputs {
  private values = new Map<string, { value: unknown; expires: number }>()
  private key(w: Workflow, step: string) {
    const { trigger, steps } = w.definition
    const prefix = steps.slice(0, steps.findIndex((s) => s.id === step) + 1)
    return [w.workspaceId, w.id, step, hash(JSON.stringify([trigger, prefix]))].join(':')
  }
  set(w: Workflow, step: string, value: unknown) {
    if (this.values.size >= 500) this.values.delete(this.values.keys().next().value!)
    this.values.set(this.key(w, step), { value: capped(value), expires: Date.now() + 3600000 })
  }
  get(w: Workflow, step: string) {
    const hit = this.values.get(this.key(w, step))
    if (hit && hit.expires > Date.now()) return hit.value
  }
}
export function runRoutes(ctx: Context, tests: TestOutputs) {
  const { store, registry, app } = ctx,
    { db } = store
  app.get(
    '/api/workflows/:id/runs',
    {
      schema: {
        ...meta('listRuns', 'List workflow runs newest first'),
        params,
        querystring: z.object({
          status: z.enum(runs.status.enumValues).optional(),
          cursor: name.optional(),
          limit: z.coerce.number().int().min(1).max(100).default(30),
        }),
      },
    },
    (req) => {
      const ws = workspace(req),
        { id } = req.params,
        { status, cursor, limit } = req.query
      need(store.workflow(ws, id))
      const result = db
        .select({
          id: runs.id,
          workflowId: runs.workflowId,
          workflowVersion: runs.workflowVersion,
          status: runs.status,
          startedAt: runs.startedAt,
          finishedAt: runs.finishedAt,
          createdAt: runs.createdAt,
          error: runs.error,
          replayOf: runs.replayOf,
        })
        .from(runs)
        .where(
          and(
            eq(runs.workspaceId, ws),
            eq(runs.workflowId, id),
            status ? eq(runs.status, status) : undefined,
            cursor ? lt(runs.id, cursor) : undefined,
          ),
        )
        .orderBy(desc(runs.id))
        .limit(limit + 1)
        .all()
      return {
        items: result.slice(0, limit),
        nextCursor: result.length > limit ? result[limit - 1].id : undefined,
      }
    },
  )
  const dead = (runId: string) =>
    db
      .select()
      .from(jobs)
      .where(and(eq(jobs.dedupeKey, 'run.execute:' + runId), eq(jobs.status, 'dead')))
      .get()
  app.get(
    '/api/runs/:id',
    {
      schema: { ...meta('getRun', 'Inspect the run snapshot, trigger and step attempts'), params },
    },
    (req) => {
      const ws = workspace(req),
        run = need(store.run(ws, req.params.id))
      return {
        ...run,
        trigger: triggerPayload(store, run.triggerEventId),
        steps: store.steps(ws, run.id),
        canRedrive: !!dead(run.id),
      }
    },
  )
  app.post(
    '/api/runs/:id/replay',
    {
      schema: {
        ...meta('replayRun', 'Run the original event through the current definition', 'run'),
        params,
      },
    },
    (req) => {
      const ws = workspace(req),
        run = need(store.run(ws, req.params.id))
      const row = need(store.workflow(ws, run.workflowId))
      checkDefinition(ctx, ws, recover(ctx, row, structuredClone(row.definition)), true)
      if (req.actor.tokenId && !row.enabled)
        throw new ApiError(403, 'Enable the workflow before replaying as an agent', 'FORBIDDEN')
      const replay = enqueueRun(store, row, run.triggerEventId, run.id)
      return { id: replay.id, runId: replay.id, replayOf: run.id }
    },
  )
  app.post(
    '/api/runs/:id/redrive',
    { schema: { ...meta('redriveRun', 'Resume a dead execution job', 'run'), params } },
    (req) => {
      const run = need(store.run(workspace(req), req.params.id)),
        job = dead(run.id)
      if (!job || !store.queue.redrive(job.id)) invalid('No dead job to resume')
      return { runId: run.id, queued: true }
    },
  )
  app.post(
    '/api/workflows/:id/steps/:stepId/test',
    {
      schema: {
        ...meta('testStep', 'Execute one saved step with prior test or sample data', 'build'),
        params: params.extend({ stepId: name }),
      },
    },
    async (req) => {
      const ws = workspace(req),
        row = need(store.workflow(ws, req.params.id)),
        def = row.definition
      const trigger = need(def.trigger),
        steps: Values = Object.create(null)
      const sample = (s: (typeof def.steps)[number]) =>
        tests.get(row, s.id) ?? registry.getOperation(s.integrationId, s.operationKey)?.sample
      const scope = { trigger: sample(trigger), steps }
      for (const s of def.steps) {
        if (s.id !== req.params.stepId) {
          steps[s.id] = { output: sample(s) }
          continue
        }
        const args = prepare(ctx, ws, s, scope)
        if (req.actor.tokenId && args.operation?.agent?.classification === 'destructive')
          return ask(ctx, req.actor, 'action.run', {
            integrationId: s.integrationId,
            operationKey: s.operationKey,
            inputs: args.inputs,
            connectionId: s.connectionId,
          })
        const classification = args.operation?.agent?.classification ?? 'write'
        if (
          req.actor.tokenId &&
          classification !== 'read' &&
          (!req.actor.scopes.includes('run') || classification === 'destructive')
        )
          throw new ApiError(403, 'This action requires human approval or run scope', 'FORBIDDEN')
        const result = await executePrepared(args, 'test', AbortSignal.timeout(120000), id())
        if (result.kind === 'ok') tests.set(row, s.id, result.output)
        return {
          ...result,
          stepId: s.id,
          status:
            result.kind === 'ok' ? 'success' : result.kind === 'filtered' ? 'filtered' : 'failed',
          input: capped(redact(args.inputs, args.connection)),
          output: result.kind === 'ok' ? capped(result.output) : undefined,
          raw: 'raw' in result ? capped(result.raw) : undefined,
        }
      }
      throw new ApiError(404, 'Unknown step', 'NOT_FOUND')
    },
  )
}
