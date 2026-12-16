import { and, eq, lte, sql } from 'drizzle-orm'
import type { Values } from '@trigloop/schema'
import { jobs, type Job } from './tables'
import type { Store } from './store'
import { capped } from './crypto'

type EnqueueOptions = { runAt?: number; maxAttempts?: number; dedupeKey?: string }
export interface Queue {
  enqueue(type: string, payload: Values, opts?: EnqueueOptions): Job
  lease(workerId: string, types: string[], leaseMs?: number): Job | undefined
  heartbeat(id: string, workerId: string, leaseMs?: number): boolean
  complete(id: string, workerId: string): boolean
  fail(id: string, workerId: string, err: unknown): boolean
  redrive(id: string): boolean
  reap(): number
}
export class SqliteQueue implements Queue {
  constructor(
    private store: Store,
    private now: () => number = Date.now,
  ) {}
  enqueue(type: string, payload: Values, opts: EnqueueOptions = {}) {
    const { db } = this.store
    return this.store.atomic(() => {
      const inserted = db
        .insert(jobs)
        .values({ type, payload: capped(payload), ...opts, runAt: opts.runAt ?? this.now() })
        .onConflictDoNothing()
        .returning()
        .get()
      if (inserted) return inserted
      const existing = db
        .select()
        .from(jobs)
        .where(and(eq(jobs.dedupeKey, opts.dedupeKey!), sql`status != 'done'`))
        .get()
      if (!existing) throw Error('Failed to enqueue')
      return existing
    })
  }
  lease(workerId: string, types: string[], ms = 60000) {
    if (!types.length) return
    const { db } = this.store
    return this.store.atomic(() => {
      const now = this.now()
      return db
        .update(jobs)
        .set({
          status: 'leased',
          leasedUntil: now + ms,
          leasedBy: workerId,
          attempts: sql`attempts+1`,
        })
        .where(
          sql`id=(SELECT id FROM jobs WHERE status='pending' AND run_at<=${now} AND type IN (${sql.join(
            types.map((t) => sql`${t}`),
            sql`,`,
          )}) ORDER BY run_at,id LIMIT 1)`,
        )
        .returning()
        .get()
    })
  }
  private owned(id: string, worker: string) {
    return and(
      eq(jobs.id, id),
      eq(jobs.status, 'leased'),
      eq(jobs.leasedBy, worker),
      sql`leased_until > ${this.now()}`,
    )
  }
  heartbeat(id: string, worker: string, ms = 60000) {
    return !!this.store.db
      .update(jobs)
      .set({ leasedUntil: this.now() + ms })
      .where(this.owned(id, worker))
      .run().changes
  }
  complete(id: string, worker: string) {
    return !!this.store.db
      .update(jobs)
      .set({ status: 'done', leasedBy: null, leasedUntil: null })
      .where(this.owned(id, worker))
      .run().changes
  }
  defer(id: string, worker: string, runAt: number) {
    return !!this.store.db
      .update(jobs)
      .set({ status: 'pending', leasedBy: null, leasedUntil: null, attempts: 0, runAt })
      .where(this.owned(id, worker))
      .run().changes
  }
  fail(id: string, worker: string, err: unknown) {
    const { db } = this.store
    const job = db.select().from(jobs).where(this.owned(id, worker)).get()
    if (!job) return false
    return !!db
      .update(jobs)
      .set({
        status: job.attempts >= job.maxAttempts ? 'dead' : 'pending',
        lastError: err instanceof Error ? 'Job failed (' + err.name + ')' : 'Job failed',
        leasedBy: null,
        leasedUntil: null,
        runAt:
          this.now() + Math.min(2 ** job.attempts * 1000, 300000) + Math.floor(Math.random() * 500),
      })
      .where(this.owned(id, worker))
      .run().changes
  }
  redrive(id: string) {
    return !!this.store.db
      .update(jobs)
      .set({ status: 'pending', attempts: 0, lastError: null, runAt: this.now() })
      .where(and(eq(jobs.id, id), eq(jobs.status, 'dead')))
      .run().changes
  }
  reap() {
    return this.store.db
      .update(jobs)
      .set({ status: 'pending', leasedBy: null, leasedUntil: null })
      .where(and(eq(jobs.status, 'leased'), lte(jobs.leasedUntil, this.now())))
      .run().changes
  }
}
