import {
  sqliteTable as table,
  integer,
  text,
  blob,
  uniqueIndex,
  index,
} from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'
import { monotonicFactory } from 'ulid'
import type { Values, WorkflowDefinition } from '@trigloop/schema'
export const id = monotonicFactory()
const pk = () =>
  text('id')
    .primaryKey()
    .$defaultFn(() => id())
const created = () => integer('created_at').notNull().$defaultFn(Date.now)
const updated = () => integer('updated_at').notNull().$defaultFn(Date.now).$onUpdateFn(Date.now)
const json = <T = Values>(name: string) => text(name, { mode: 'json' }).$type<T>()
const workspace = () =>
  text('workspace_id')
    .notNull()
    .references(() => workspaces.id)
const user = () =>
  text('user_id')
    .notNull()
    .references(() => users.id)
const workflow = () =>
  text('workflow_id')
    .notNull()
    .references(() => workflows.id, { onDelete: 'cascade' })
export const users = table('users', {
  id: pk(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  createdAt: created(),
})
export const sessions = table('sessions', {
  id: pk(),
  userId: user(),
  expiresAt: integer('expires_at').notNull(),
  createdAt: created(),
})
export const workspaces = table('workspaces', {
  id: pk(),
  name: text('name').notNull(),
  ownerUserId: text('owner_user_id')
    .notNull()
    .unique()
    .references(() => users.id),
  agentsCanEnableWorkflows: integer('agents_can_enable_workflows', { mode: 'boolean' })
    .notNull()
    .default(false),
  createdAt: created(),
})
export const connections = table('connections', {
  id: pk(),
  workspaceId: workspace(),
  integrationId: text('integration_id').notNull(),
  label: text('label').notNull(),
  authType: text('auth_type').notNull(),
  enc: blob('secrets_enc', { mode: 'buffer' }).notNull(),
  iv: blob('secrets_iv', { mode: 'buffer' }).notNull(),
  tag: blob('secrets_tag', { mode: 'buffer' }).notNull(),
  meta: json('meta_json').notNull().default({}),
  status: text('status', { enum: ['ok', 'error', 'expired'] })
    .notNull()
    .default('ok'),
  lastTestedAt: integer('last_tested_at'),
  createdAt: created(),
  updatedAt: updated(),
})
export const oauthStates = table('oauth_states', {
  state: text('state').primaryKey(),
  workspaceId: workspace(),
  integrationId: text('integration_id').notNull(),
  codeVerifier: text('code_verifier').notNull(),
  redirectTo: text('redirect_to').notNull(),
  connectionId: text('connection_id'),
  expiresAt: integer('expires_at').notNull(),
  label: text('label').notNull(),
})
export type Draft = Omit<WorkflowDefinition, 'trigger'> &
  Partial<Pick<WorkflowDefinition, 'trigger'>>
export const workflows = table('workflows', {
  id: pk(),
  workspaceId: workspace(),
  name: text('name').notNull(),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(false),
  definition: json<Draft>('definition_json').notNull(),
  webhookSecret: text('webhook_secret').notNull(),
  version: integer('version').notNull().default(1),
  createdAt: created(),
  updatedAt: updated(),
})
export const triggerState = table('trigger_state', {
  workflowId: workflow().primaryKey(),
  cursor: json('cursor_json').notNull().default({}),
  enc: blob('secrets_enc', { mode: 'buffer' }),
  iv: blob('secrets_iv', { mode: 'buffer' }),
  tag: blob('secrets_tag', { mode: 'buffer' }),
  updatedAt: updated(),
})
export const triggerEvents = table(
  'trigger_events',
  {
    id: pk(),
    workflowId: workflow(),
    dedupeKey: text('dedupe_key'),
    payload: json('payload_json').notNull(),
    receivedAt: integer('received_at').notNull().$defaultFn(Date.now),
  },
  (t) => [uniqueIndex('event_key').on(t.workflowId, t.dedupeKey)],
)
export const runs = table(
  'runs',
  {
    id: pk(),
    workspaceId: workspace(),
    workflowId: workflow(),
    workflowVersion: integer('workflow_version').notNull(),
    triggerEventId: text('trigger_event_id')
      .notNull()
      .references(() => triggerEvents.id, { onDelete: 'cascade' }),
    status: text('status', { enum: ['queued', 'running', 'success', 'failed', 'filtered'] })
      .notNull()
      .default('queued'),
    definition: json<WorkflowDefinition>('definition_json').notNull(),
    resumeStepIndex: integer('resume_step_index').notNull().default(0),
    error: json('error_json'),
    startedAt: integer('started_at'),
    finishedAt: integer('finished_at'),
    replayOf: text('replay_of'),
    createdAt: created(),
  },
  (t) => [index('workflow_runs').on(t.workspaceId, t.workflowId, t.id)],
)
export const stepRuns = table(
  'step_runs',
  {
    id: pk(),
    runId: text('run_id')
      .notNull()
      .references(() => runs.id, { onDelete: 'cascade' }),
    stepId: text('step_id').notNull(),
    integrationId: text('integration_id').notNull(),
    operationKey: text('operation_key').notNull(),
    attempt: integer('attempt').notNull(),
    idempotencyKey: text('idempotency_key').notNull(),
    status: text('status', {
      enum: ['running', 'success', 'failed', 'skipped', 'filtered', 'unknown'],
    }).notNull(),
    input: json('input_json'),
    output: json<unknown>('output_json'),
    raw: json<unknown>('raw_json'),
    error: json('error_json'),
    warnings: json<string[]>('warnings_json'),
    startedAt: integer('started_at').notNull().$defaultFn(Date.now),
    finishedAt: integer('finished_at'),
  },
  (t) => [uniqueIndex('step_attempt').on(t.runId, t.stepId, t.attempt)],
)
export const apiTokens = table('api_tokens', {
  id: pk(),
  workspaceId: workspace(),
  userId: user(),
  name: text('name').notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  prefix: text('prefix').notNull(),
  scopes: json<string[]>('scopes_json').notNull(),
  lastUsedAt: integer('last_used_at'),
  expiresAt: integer('expires_at'),
  revokedAt: integer('revoked_at'),
  createdAt: created(),
})
export const approvals = table('approval_requests', {
  id: pk(),
  workspaceId: workspace(),
  kind: text('kind').notNull(),
  requestedByTokenId: text('requested_by_token_id').notNull(),
  payload: json('payload_json').notNull(),
  status: text('status', { enum: ['pending', 'approved', 'rejected', 'expired'] })
    .notNull()
    .default('pending'),
  resultRef: text('result_ref'),
  expiresAt: integer('expires_at').notNull(),
  decidedAt: integer('decided_at'),
  createdAt: created(),
})
export const auditLog = table('audit_log', {
  id: pk(),
  workspaceId: workspace(),
  actor: text('actor').notNull(),
  action: text('action').notNull(),
  targetType: text('target_type').notNull(),
  targetId: text('target_id'),
  details: json('details_json').notNull().default({}),
  createdAt: created(),
})
export const jobs = table(
  'jobs',
  {
    id: pk(),
    type: text('type').notNull(),
    payload: json('payload_json').notNull(),
    dedupeKey: text('dedupe_key'),
    status: text('status', { enum: ['pending', 'leased', 'done', 'dead'] })
      .notNull()
      .default('pending'),
    attempts: integer('attempts').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(5),
    runAt: integer('run_at').notNull().$defaultFn(Date.now),
    leasedUntil: integer('leased_until'),
    leasedBy: text('leased_by'),
    lastError: text('last_error'),
    createdAt: created(),
  },
  (t) => [
    index('due').on(t.status, t.runAt),
    uniqueIndex('active_job')
      .on(t.dedupeKey)
      .where(sql`${t.status} != 'done'`),
  ],
)
export const files = table('files', {
  id: pk(),
  workspaceId: workspace(),
  name: text('name').notNull(),
  mimeType: text('mime_type').notNull(),
  size: integer('size').notNull(),
  path: text('path').notNull(),
  expiresAt: integer('expires_at').notNull(),
  createdAt: created(),
})
export type Connection = typeof connections.$inferSelect
export type Workflow = typeof workflows.$inferSelect
export type Run = typeof runs.$inferSelect
export type Job = typeof jobs.$inferSelect
