import { z } from 'zod'
import { and, eq } from 'drizzle-orm'
import { mkdirSync, writeFileSync, existsSync, rmdirSync } from 'node:fs'
import { join } from 'node:path'
import { capped, connections, id, redact } from '@trigloop/db'
import { operationToMcpTool, IntegrationManifestSchema, type Values } from '@trigloop/schema'
import { executeOperation } from '@trigloop/engine'
import {
  type Context,
  type Actor,
  meta,
  invalid,
  need,
  ApiError,
  workspace,
  values,
} from './context'
import { ask, actionData, validateDraft } from './requests'
export function install(ctx: Context, data: unknown) {
  const m = IntegrationManifestSchema.parse(data)
  const dir = join(ctx.store.config.INTEGRATIONS_DIR, m.id)
  if (existsSync(dir) || ctx.registry.get(m.id)) invalid('Integration already installed')
  mkdirSync(dir)
  try {
    writeFileSync(join(dir, 'manifest.json'), JSON.stringify(data, null, 2) + '\n', { flag: 'wx' })
  } catch {
    rmdirSync(dir)
    throw new ApiError(500, 'Could not save integration')
  }
  ctx.registry.loadFromDir(
    ctx.store.config.INTEGRATIONS_DIR,
    ctx.store.config.NODE_ENV === 'production',
  )
  return { id: m.id, installed: true }
}
export async function runAction(ctx: Context, actor: Actor, data: z.infer<typeof actionData>) {
  const { registry, store } = ctx,
    { workspaceId } = actor
  const m = need(registry.get(data.integrationId)),
    op = need(
      m.actions.find(
        (o) => o.key === data.operationKey && !o.hidden && o.agent?.exposeAsTool !== false,
      ),
    )
  const classification = op.agent?.classification ?? 'write'
  if (actor.tokenId && classification !== 'read' && !actor.scopes.includes('run'))
    throw new ApiError(403, 'Run scope required', 'FORBIDDEN')
  const row =
    m.auth.type === 'none'
      ? undefined
      : need(store.connection(workspaceId, data.connectionId ?? ''))
  if (row && (row.integrationId !== m.id || row.status !== 'ok')) invalid('Invalid connection')
  if (actor.tokenId && classification === 'destructive') return ask(ctx, actor, 'action.run', data)
  const connection = row && store.decrypt(row)
  const result = await executeOperation({
    manifest: m,
    operation: op,
    inputs: data.inputs,
    connection,
    scope: {},
    mode: 'run',
    access: { store, workspaceId, connectionId: row?.id },
    idempotencyKey: id(),
    signal: AbortSignal.timeout(120000),
  })
  return redact(
    { ...result, raw: undefined, output: result.kind === 'ok' ? capped(result.output) : undefined },
    connection,
  )
}
export function agentActions(ctx: Context) {
  const { app, registry, store } = ctx
  app.post(
    '/api/integrations/validate',
    {
      schema: {
        ...meta('validateManifest', 'Validate a manifest before installing it', 'build'),
        body: z.object({ manifest: values }),
      },
    },
    (req) => validateDraft(req.body.manifest),
  )
  app.post(
    '/api/integrations',
    {
      schema: {
        ...meta('createIntegration', 'Install a new manifest or request human approval', 'build'),
        body: z.object({ manifest: values }),
      },
    },
    (req) => {
      if (req.actor.tokenId && !store.config.TRIGLOOP_ALLOW_AGENT_INTEGRATIONS)
        return ask(ctx, req.actor, 'integration.install', req.body)
      return install(ctx, req.body.manifest)
    },
  )
  app.get(
    '/api/actions',
    { schema: meta('listActions', 'Get callable operations for active connections') },
    (req) => {
      const rows = store.db
        .select({ id: connections.id, integrationId: connections.integrationId })
        .from(connections)
        .where(and(eq(connections.workspaceId, workspace(req)), eq(connections.status, 'ok')))
        .all()
      return registry.list().flatMap((m) => {
        const ids = rows.filter((r) => r.integrationId === m.id).map((r) => r.id)
        if (!ids.length && m.auth.type !== 'none') return []
        return m.actions
          .filter((o) => !o.hidden && o.agent?.exposeAsTool !== false)
          .map((op) => {
            const tool = operationToMcpTool(m, op)
            const schema = tool.inputSchema
            if (ids.length) {
              schema.properties = {
                ...(schema.properties as Values),
                connectionId: {
                  type: 'string',
                  enum: ids,
                  description: 'Choose an account from list_connections.',
                },
              }
              if (ids.length > 1)
                schema.required = [...((schema.required as string[]) ?? []), 'connectionId']
            }
            return {
              ...tool,
              integrationId: m.id,
              operationKey: op.key,
              defaultConnectionId: ids.length === 1 ? ids[0] : undefined,
            }
          })
      })
    },
  )
  app.post(
    '/api/actions/run',
    {
      schema: {
        ...meta(
          'runAction',
          'Call an integration action or request approval for a destructive action',
        ),
        body: actionData,
      },
    },
    (req) => runAction(ctx, req.actor, req.body),
  )
}
