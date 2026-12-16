import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { connections, type Connection } from '@trigloop/db'
import {
  buildZodFromFields,
  secretPlaceholder,
  type Values,
  type IntegrationManifest,
} from '@trigloop/schema'
import { request, HttpFailure } from '@trigloop/engine'
import {
  type Context,
  credentials,
  need,
  invalid,
  manifest,
  meta,
  name,
  params,
  values,
  workspace,
} from './context'
export function present(row: Connection, ctx: Context) {
  const { enc: _enc, iv: _iv, tag: _tag, workspaceId: _ws, ...safe } = row
  const auth = ctx.registry.get(row.integrationId)?.auth
  const fields = auth && 'fields' in auth ? (auth.fields ?? []) : []
  const data = ctx.store.decrypt(row)
  return {
    ...safe,
    values: Object.fromEntries(
      fields
        .filter((f) => Object.hasOwn(data, f.key))
        .map((f) => [f.key, f.secret || f.fields ? { __secret: 'set' } : data[f.key]]),
    ),
  }
}
function validate(m: IntegrationManifest, input: Values, previous: Values = {}) {
  if (m.auth.type === 'none' || m.auth.type === 'oauth2')
    return invalid('Unsupported authentication method')
  const data = Object.fromEntries(
    Object.entries(input).map(([k, v]) => [
      k,
      secretPlaceholder.safeParse(v).success ? previous[k] : v,
    ]),
  )
  return buildZodFromFields(m.auth.fields, { allowTemplates: false }).parse({
    ...previous,
    ...data,
  })
}
async function test(
  m: IntegrationManifest,
  connection: Values,
  access?: import('@trigloop/engine').HttpArgs['access'],
) {
  try {
    if ('test' in m.auth && m.auth.test)
      await request({ manifest: m, operation: m.auth.test, connection, inputs: {}, access })
    return { ok: true, status: 'ok' as const, message: 'Connection verified' }
  } catch (e) {
    return {
      ok: false,
      status: 'error' as const,
      message: e instanceof HttpFailure ? e.message : 'Connection failed',
    }
  }
}
export function createConnection(
  ctx: Context,
  workspaceId: string,
  body: z.infer<typeof credentials>,
) {
  const m = manifest(ctx.registry, body.integrationId)
  const data = validate(m, body.values)
  const row = ctx.store.db
    .insert(connections)
    .values({
      workspaceId,
      authType: m.auth.type,
      label: body.label,
      integrationId: m.id,
      ...ctx.store.encrypt(data),
    })
    .returning()
    .get()
  return present(row, ctx)
}
export function connectionRoutes(ctx: Context) {
  const { app, store, registry } = ctx,
    { db } = store
  const where = (ws: string, id: string) =>
    and(eq(connections.workspaceId, ws), eq(connections.id, id))
  app.get(
    '/api/connections',
    {
      schema: {
        ...meta('listConnections', 'List redacted connections'),
        querystring: z.object({ integrationId: name.optional() }),
      },
    },
    (req) =>
      db
        .select()
        .from(connections)
        .where(
          and(
            eq(connections.workspaceId, workspace(req)),
            req.query.integrationId
              ? eq(connections.integrationId, req.query.integrationId)
              : undefined,
          ),
        )
        .all()
        .map((row) => {
          const view = present(row, ctx)
          return req.actor.tokenId ? { ...view, values: {} } : view
        }),
  )
  app.post(
    '/api/connections',
    {
      schema: {
        ...meta('createConnection', 'Store encrypted credentials', 'session'),
        body: credentials,
      },
    },
    (req) => createConnection(ctx, workspace(req), req.body),
  )
  app.patch(
    '/api/connections/:id',
    {
      schema: {
        ...meta('updateConnection', 'Replace connection credentials or label', 'session'),
        params,
        body: z.object({ label: name.optional(), values: values.optional() }),
      },
    },
    (req) => {
      const row = need(store.connection(workspace(req), req.params.id))
      const data = validate(
        manifest(registry, row.integrationId),
        req.body.values ?? {},
        store.decrypt(row),
      )
      return present(
        db
          .update(connections)
          .set({ label: req.body.label ?? row.label, ...store.encrypt(data) })
          .where(where(workspace(req), row.id))
          .returning()
          .get(),
        ctx,
      )
    },
  )
  app.delete(
    '/api/connections/:id',
    { schema: { ...meta('deleteConnection', 'Remove a saved connection', 'session'), params } },
    (req) => {
      need(
        db
          .delete(connections)
          .where(where(workspace(req), req.params.id))
          .returning()
          .get(),
      )
      return { ok: true }
    },
  )
  app.post(
    '/api/connections/test',
    {
      schema: {
        ...meta('testCredentials', 'Check unsaved credentials', 'session'),
        body: credentials.omit({ label: true }).extend({ connectionId: name.optional() }),
      },
    },
    (req) => {
      const m = manifest(registry, req.body.integrationId)
      const prev = req.body.connectionId
        ? need(store.connection(workspace(req), req.body.connectionId))
        : undefined
      if (prev && prev.integrationId !== m.id) invalid('Incompatible connection')
      return test(m, validate(m, req.body.values, prev ? store.decrypt(prev) : {}))
    },
  )
  app.post(
    '/api/connections/:id/test',
    { schema: { ...meta('testConnection', 'Verify a stored connection', 'build'), params } },
    async (req) => {
      const row = need(store.connection(workspace(req), req.params.id))
      const result = await test(manifest(registry, row.integrationId), store.decrypt(row), {
        store,
        workspaceId: workspace(req),
        connectionId: row.id,
      })
      db.update(connections)
        .set({ status: result.status, lastTestedAt: Date.now() })
        .where(where(workspace(req), row.id))
        .run()
      return result
    },
  )
}
