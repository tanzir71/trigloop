import { z } from 'zod'
import { eq } from 'drizzle-orm'
import { approvals, workspaces, type Workflow } from '@trigloop/db'
import { IntegrationManifestSchema, issues } from '@trigloop/schema'
import {
  type Context,
  type Actor,
  ApiError,
  invalid,
  need,
  name,
  values,
  scopeSchema,
} from './context'
const connect = z.object({ integrationId: name, label: name.optional() }).strict()
export const actionData = z
  .object({
    integrationId: name,
    operationKey: name,
    inputs: values,
    connectionId: name.optional(),
  })
  .strict()
const kinds = {
  'connection.create': connect,
  'connection.reconnect': connect.extend({ connectionId: name }),
  'workflow.enable': z.object({ workflowId: name }).strict(),
  'action.run': actionData,
  'integration.install': z.object({ manifest: values }).strict(),
  'token.scope': z.object({ scopes: z.array(scopeSchema).nonempty() }).strict(),
}
export const requestKind = z.enum([
  'connection.create',
  'connection.reconnect',
  'workflow.enable',
  'action.run',
  'integration.install',
  'token.scope',
])
export type Kind = z.infer<typeof requestKind>
export function validateDraft(data: unknown) {
  const parsed = IntegrationManifestSchema.safeParse(data)
  if (!parsed.success) return { valid: false, errors: issues(parsed.error) }
  return { valid: true, errors: [] }
}
export function ask(ctx: Context, actor: Actor, kind: Kind, input: Record<string, unknown>) {
  const { store, registry } = ctx,
    { workspaceId, tokenId } = actor
  const scope = kind === 'action.run' ? 'run' : 'build'
  if (!tokenId || !actor.scopes.includes(scope))
    throw new ApiError(403, 'Insufficient scope', 'FORBIDDEN')
  const payload: Record<string, unknown> = { ...kinds[kind].parse(input) }
  if (kind === 'workflow.enable') {
    const w = need(store.workflow(workspaceId, String(payload.workflowId)))
    payload.version = w.version
  } else if (kind === 'integration.install') {
    const draft = IntegrationManifestSchema.parse(payload.manifest)
    if (registry.get(draft.id)) invalid('Integration already installed')
  } else if (kind === 'connection.create' || kind === 'connection.reconnect') {
    const m = need(registry.get(String(payload.integrationId)))
    if (m.auth.type === 'none') invalid('No connection required')
    if (
      payload.connectionId &&
      need(store.connection(workspaceId, String(payload.connectionId))).integrationId !== m.id
    )
      invalid('Incompatible connection')
  } else if (kind === 'action.run') {
    const data = actionData.parse(payload)
    const m = need(registry.get(data.integrationId))
    need(
      m.actions.find(
        (a) => !a.hidden && a.key === data.operationKey && a.agent?.exposeAsTool !== false,
      ),
    )
    if (
      m.auth.type !== 'none' &&
      need(store.connection(workspaceId, data.connectionId ?? '')).integrationId !== m.id
    )
      invalid('Incompatible connection')
  }
  const expiresAt = Date.now() + 86400000
  const { id } = store.db
    .insert(approvals)
    .values({ workspaceId, requestedByTokenId: tokenId, kind, payload, expiresAt })
    .returning()
    .get()
  return {
    id,
    approvalId: id,
    status: 'pending',
    approveUrl: store.config.PUBLIC_BASE_URL + '/approve/' + id,
    expiresAt,
  }
}
export function needsApproval(ctx: Context, actor: Actor, w: Workflow) {
  if (!actor.tokenId) return false
  if (
    !ctx.store.db.select().from(workspaces).where(eq(workspaces.id, actor.workspaceId)).get()
      ?.agentsCanEnableWorkflows
  )
    return true
  return w.definition.steps.some(
    (s) =>
      ctx.registry.getOperation(s.integrationId, s.operationKey)?.agent?.classification ===
      'destructive',
  )
}
