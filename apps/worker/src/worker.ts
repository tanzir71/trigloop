import { unlinkSync } from 'node:fs'
import { and, eq, lt, sql } from 'drizzle-orm'
import { setTimeout as sleep } from 'node:timers/promises'
import {
  files,
  jobs,
  sessions,
  oauthStates,
  runs,
  triggerEvents,
  id,
  type Store,
  type Job,
} from '@trigloop/db'
import { tick, triggerJobs, type Runtime } from '@trigloop/engine'
import { runWorkflow, type WorkerOptions } from './run'
export const types = ['run.execute', 'maintenance.prune', ...triggerJobs]
export function prune(store: Store) {
  const { db } = store,
    now = Date.now(),
    cutoff = now - store.config.RUN_RETENTION_DAYS * 86400000
  for (const row of db.select().from(files).where(lt(files.expiresAt, now)).all()) {
    try {
      unlinkSync(row.path)
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
    }
    db.delete(files).where(eq(files.id, row.id)).run()
  }
  db.delete(sessions).where(lt(sessions.expiresAt, now)).run()
  db.delete(oauthStates).where(lt(oauthStates.expiresAt, now)).run()
  db.delete(runs).where(lt(runs.finishedAt, cutoff)).run()
  db.delete(triggerEvents)
    .where(
      and(
        lt(triggerEvents.receivedAt, cutoff),
        sql`not exists(select 1 from runs where trigger_event_id=trigger_events.id)`,
      ),
    )
    .run()
  db.delete(jobs)
    .where(and(eq(jobs.status, 'done'), lt(jobs.createdAt, cutoff)))
    .run()
}
export async function perform(ctx: Runtime, job: Job, options: WorkerOptions = {}) {
  const { queue } = ctx.store,
    owner = job.leasedBy!
  const controller = new AbortController()
  const beat = setInterval(() => {
    if (!queue.heartbeat(job.id, owner)) controller.abort()
  }, 20000)
  try {
    if (job.type === 'run.execute') await runWorkflow(ctx, job, controller.signal, options)
    else if (triggerJobs.includes(job.type)) await tick(ctx, job)
    else if (job.type === 'maintenance.prune') {
      prune(ctx.store)
      queue.defer(job.id, owner, Date.now() + 86400000)
    } else throw Error('Unknown job type')
    queue.complete(job.id, owner)
  } finally {
    clearInterval(beat)
  }
}
export async function work(ctx: Runtime, signal: AbortSignal) {
  const { queue, config } = ctx.store
  queue.reap()
  queue.enqueue('maintenance.prune', {}, { dedupeKey: 'maintenance.prune' })
  const reaper = setInterval(() => queue.reap(), 15000)
  async function loop() {
    while (!signal.aborted) {
      const owner = id(),
        job = queue.lease(owner, types)
      if (!job) {
        await sleep(500)
        continue
      }
      try {
        if (ctx.registry.changed())
          ctx.registry.loadFromDir(config.INTEGRATIONS_DIR, config.NODE_ENV === 'production')
        await perform(ctx, job)
      } catch (e) {
        queue.fail(job.id, owner, e)
      }
    }
  }
  try {
    await Promise.all(Array.from({ length: config.WORKER_CONCURRENCY }, loop))
  } finally {
    clearInterval(reaper)
  }
}
