import { CronExpressionParser } from 'cron-parser'
import { and, eq, ne } from 'drizzle-orm'
import { jobs, triggerState, workflows, type Job, type Workflow } from '@trigloop/db'
import { defaults, type Values } from '@trigloop/schema'
import type { Runtime } from './execute'
import { readState, subscription, triggerRequest } from './subscriptions'
import { enqueueEvent } from './events'
import { pollBatch } from './poll'
import { HttpFailure } from './http'

export const triggerJobs = [
  'trigger.schedule',
  'trigger.poll',
  'trigger.webhookCheck',
  'trigger.renew',
]
export function nextFire(inputs: Values, now = Date.now()) {
  try {
    return CronExpressionParser.parse(String(inputs.cron), {
      currentDate: new Date(now),
      tz: String(inputs.timezone ?? 'UTC'),
    })
      .next()
      .getTime()
  } catch {
    throw new HttpFailure('Invalid cron expression or time zone', 400)
  }
}
function trigger(ctx: Runtime, w: Workflow) {
  const t = w.definition.trigger
  const spec =
    t && ctx.registry.get(t.integrationId)?.triggers.find((o) => o.key === t.operationKey)
  if (!t || !spec) throw new HttpFailure('Select a trigger', 400)
  return { spec, inputs: defaults(spec.inputs, t.inputs) }
}
const changing = new Set<string>()
export function changingTrigger(id: string) {
  return changing.has(id)
}
export async function setEnabled(ctx: Runtime, w: Workflow, enabled: boolean) {
  if (changing.has(w.id)) throw new HttpFailure('Trigger change already in progress', 409)
  if (w.enabled === enabled) return w
  changing.add(w.id)
  try {
    const { store } = ctx,
      { db, queue } = store
    const { spec, inputs } = trigger(ctx, w)
    let { secrets } = readState(store, w)
    let cursor: Values = {}
    const schedule = new Map<string, number>()
    let events: ReturnType<typeof pollBatch>['events'] = []
    if (spec.kind === 'webhook' && spec.subscribe) {
      secrets = await subscription(ctx, w, spec.subscribe, enabled ? 'create' : 'delete', secrets)
      if (enabled && spec.subscribe.check)
        schedule.set('trigger.webhookCheck', Date.now() + 86400000)
      if (enabled && spec.subscribe.renew)
        schedule.set('trigger.renew', Date.now() + spec.subscribe.renew.everyHours * 3600000)
    } else if (enabled && spec.kind === 'schedule') {
      const nextFireAt = nextFire(inputs)
      cursor = { nextFireAt }
      schedule.set('trigger.schedule', nextFireAt)
    } else if (enabled && spec.kind === 'polling') {
      const output = await triggerRequest(ctx, w, spec.operation, { cursor: { value: '' } })
      const batch = pollBatch(spec, output, {}, true)
      cursor = batch.cursor
      events = batch.events
      schedule.set('trigger.poll', Date.now() + spec.intervalSeconds * 1000)
    }
    return store.atomic(() => {
      const row = db
        .update(workflows)
        .set({ enabled })
        .where(
          and(
            eq(workflows.id, w.id),
            eq(workflows.version, w.version),
            eq(workflows.enabled, !enabled),
          ),
        )
        .returning()
        .get()
      if (!row) throw new HttpFailure('Workflow changed during activation', 409)
      const data = { cursor, ...store.encrypt(secrets) }
      db.insert(triggerState)
        .values({ workflowId: w.id, ...data })
        .onConflictDoUpdate({ target: triggerState.workflowId, set: data })
        .run()
      for (const type of triggerJobs) {
        const dedupeKey = type + ':' + w.id
        db.update(jobs)
          .set({ status: 'done', leasedBy: null, leasedUntil: null })
          .where(and(eq(jobs.dedupeKey, dedupeKey), ne(jobs.status, 'done')))
          .run()
        const runAt = schedule.get(type)
        if (runAt)
          queue.enqueue(
            type,
            { workflowId: w.id, workspaceId: w.workspaceId, version: w.version },
            { dedupeKey, runAt },
          )
      }
      for (const event of events) enqueueEvent(store, row, event.payload, event.key)
      return row
    })
  } finally {
    changing.delete(w.id)
  }
}
export async function tick(ctx: Runtime, job: Job) {
  const { store } = ctx,
    { db, queue } = store
  const ws = String(job.payload.workspaceId),
    id = String(job.payload.workflowId)
  const w = store.workflow(ws, id)
  if (!w?.enabled || w.version !== job.payload.version) return
  const { spec, inputs } = trigger(ctx, w)
  let { cursor, secrets } = readState(store, w)
  let runAt: number
  let events: ReturnType<typeof pollBatch>['events'] = []
  if (job.type === 'trigger.schedule' && spec.kind === 'schedule') {
    const now = Date.now(),
      scheduledFor = new Date(Number(cursor.nextFireAt ?? job.runAt)).toISOString()
    events = [
      { key: scheduledFor, payload: { firedAt: new Date(now).toISOString(), scheduledFor } },
    ]
    runAt = nextFire(inputs, now)
    cursor = { nextFireAt: runAt }
  } else if (job.type === 'trigger.poll' && spec.kind === 'polling') {
    const output = await triggerRequest(ctx, w, spec.operation, { cursor })
    const batch = pollBatch(spec, output, cursor, false)
    cursor = batch.cursor
    events = batch.events
    runAt = Date.now() + spec.intervalSeconds * 1000
  } else if (spec.kind === 'webhook' && spec.subscribe) {
    const renew = job.type === 'trigger.renew'
    secrets = await subscription(ctx, w, spec.subscribe, renew ? 'renew' : 'check', secrets)
    runAt = Date.now() + (renew ? spec.subscribe.renew!.everyHours : 24) * 3600000
  } else return
  store.atomic(() => {
    const current = store.workflow(ws, id)
    if (
      !current?.enabled ||
      current.version !== w.version ||
      !queue.defer(job.id, job.leasedBy!, runAt)
    )
      return
    db.update(triggerState)
      .set({ cursor, ...store.encrypt(secrets) })
      .where(eq(triggerState.workflowId, id))
      .run()
    for (const event of events) enqueueEvent(store, w, event.payload, event.key)
  })
}
