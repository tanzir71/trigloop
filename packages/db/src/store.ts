import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { and, eq, desc } from 'drizzle-orm'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { mkdirSync } from 'node:fs'
import type { Values } from '@trigloop/schema'
import { connections, workflows, runs, stepRuns, files, type Connection } from './tables'
import { encryptJson, decryptJson } from './crypto'
import { SqliteQueue } from './queue'
import type { Config } from './config'

export class Store {
  readonly db
  readonly queue: SqliteQueue
  readonly sqlite: Database.Database
  constructor(
    readonly config: Config,
    clock: () => number = Date.now,
  ) {
    if (config.DATABASE_URL !== ':memory:')
      mkdirSync(dirname(config.DATABASE_URL), { recursive: true })
    this.sqlite = new Database(config.DATABASE_URL, { timeout: 5000 })
    this.sqlite.pragma('journal_mode = WAL')
    this.sqlite.pragma('foreign_keys = ON')
    this.db = drizzle(this.sqlite)
    migrate(this.db, {
      migrationsFolder: resolve(dirname(fileURLToPath(import.meta.url)), '../migrations'),
    })
    this.queue = new SqliteQueue(this, clock)
  }
  atomic<T>(callback: () => T): T {
    return this.sqlite.transaction(callback).immediate()
  }
  close() {
    this.sqlite.close()
  }
  connection(workspaceId: string, id: string) {
    return this.db
      .select()
      .from(connections)
      .where(and(eq(connections.workspaceId, workspaceId), eq(connections.id, id)))
      .get()
  }
  workflow(workspaceId: string, id: string) {
    return this.db
      .select()
      .from(workflows)
      .where(and(eq(workflows.workspaceId, workspaceId), eq(workflows.id, id)))
      .get()
  }
  run(workspaceId: string, id: string) {
    return this.db
      .select()
      .from(runs)
      .where(and(eq(runs.workspaceId, workspaceId), eq(runs.id, id)))
      .get()
  }
  steps(workspaceId: string, runId: string) {
    if (!this.run(workspaceId, runId)) return []
    return this.db
      .select()
      .from(stepRuns)
      .where(eq(stepRuns.runId, runId))
      .orderBy(stepRuns.id)
      .all()
  }
  lastRun(workspaceId: string, workflowId: string) {
    return this.db
      .select()
      .from(runs)
      .where(and(eq(runs.workspaceId, workspaceId), eq(runs.workflowId, workflowId)))
      .orderBy(desc(runs.id))
      .limit(1)
      .get()
  }
  file(workspaceId: string, id: string) {
    const row = this.db
      .select()
      .from(files)
      .where(and(eq(files.workspaceId, workspaceId), eq(files.id, id)))
      .get()
    return row && row.expiresAt > Date.now() ? row : undefined
  }
  encrypt(value: Values) {
    return encryptJson(value, this.config.TRIGLOOP_ENCRYPTION_KEY)
  }
  decrypt(connection: Connection) {
    return decryptJson(connection, this.config.TRIGLOOP_ENCRYPTION_KEY)
  }
  saveSecrets(workspaceId: string, id: string, values: Values) {
    this.db
      .update(connections)
      .set(this.encrypt(values))
      .where(and(eq(connections.id, id), eq(connections.workspaceId, workspaceId)))
      .run()
  }
}
