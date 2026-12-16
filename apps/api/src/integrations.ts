import { z } from 'zod'
import { join } from 'node:path'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { files, id } from '@trigloop/db'
import { getPath } from '@trigloop/templating'
import { FieldSpecSchema, jsonSchemaToFieldSpec, JsonSchemaLiteSchema } from '@trigloop/schema'
import { request } from '@trigloop/engine'
import { type Context, invalid, meta, params, name, values, need, workspace } from './context'
export function integrationRoutes({ app, registry, store }: Context) {
  app.get(
    '/api/integrations',
    { schema: meta('listIntegrations', 'Browse all available integrations') },
    () =>
      registry.list().map((m) => ({
        id: m.id,
        name: m.name,
        description: m.description,
        category: m.category,
        icon: m.icon,
        brandColor: m.brandColor,
        triggerCount: m.triggers.filter((t) => !t.hidden).length,
        actionCount: m.actions.filter((a) => !a.hidden).length,
        authType: m.auth.type,
      })),
  )
  app.get(
    '/api/integrations/:id',
    {
      schema: {
        ...meta('getIntegration', 'Get fields and operations without OAuth environment names'),
        params,
      },
    },
    (req) => {
      const m = structuredClone(need(registry.get(req.params.id)))
      if (req.actor.tokenId && 'fields' in m.auth)
        for (const f of m.auth.fields ?? [])
          if (f.secret) {
            delete f.helpText
            delete f.default
            delete f.placeholder
          }
      if (m.auth.type !== 'oauth2') return m
      const { clientIdEnv: _client, clientSecretEnv: _secret, ...oauth2 } = m.auth.oauth2
      return { ...m, auth: { ...m.auth, oauth2 } }
    },
  )
  app.get(
    '/api/integrations/:id/icon',
    { schema: { ...meta('getIntegrationIcon', 'Get the integration icon'), params } },
    (req, res) => {
      const m = need(registry.get(req.params.id))
      const file = join(store.config.INTEGRATIONS_DIR, m.id, 'icon.svg')
      need(existsSync(file) ? true : null)
      return res
        .header('Content-Security-Policy', "default-src 'none'; sandbox")
        .type('image/svg+xml')
        .send(readFileSync(file))
    },
  )
  app.post(
    '/api/integrations/:id/operations/:key/options',
    {
      schema: {
        ...meta('getDynamicOptions', 'Load a page of choices for a configured field', 'build'),
        params: params.extend({ key: name }),
        body: z.object({
          inputs: values,
          connectionId: name.optional(),
          fieldKey: name.optional(),
          search: z.string().optional(),
          cursor: z.string().optional(),
        }),
      },
    },
    async (req) => {
      const m = need(registry.get(req.params.id)),
        { inputs, connectionId, fieldKey, search = '', cursor = '' } = req.body
      const op = need(registry.getOperation(m.id, req.params.key))
      const field =
        op.inputs.find((f) => f.key === fieldKey) ??
        [...m.actions, ...m.triggers]
          .flatMap((o) => o.inputs)
          .find((f) => (f.dynamicOptions ?? f.resource?.list)?.operation === op.key)
      const spec = need(field?.dynamicOptions ?? field?.resource?.list)
      const action = need(m.actions.find((a) => a.key === spec.operation))
      if (
        action.kind !== 'http' ||
        (action.operation.method !== 'GET' && action.agent?.classification !== 'read')
      )
        return invalid('Expected a read operation')
      const connection =
        m.auth.type === 'none'
          ? undefined
          : need(store.connection(workspace(req), connectionId ?? ''))
      if (connection && connection.integrationId !== m.id) invalid('Incompatible connection')
      const { output, nextCursor } = await request({
        manifest: m,
        operation: action.operation,
        inputs,
        connection: connection && store.decrypt(connection),
        scope: { options: { search, cursor } },
        singlePage: true,
        cursor,
        access: { store, workspaceId: workspace(req), connectionId },
      })
      const list = Array.isArray(output) ? output : getPath(output, spec.itemsPath)
      if (!Array.isArray(list)) return invalid('Expected an array of options')
      const items = list.map((v) => ({
        value: String(getPath(v, spec.valuePath)),
        label: String(getPath(v, spec.labelPath)),
        description: spec.descriptionPath ? String(getPath(v, spec.descriptionPath)) : undefined,
      }))
      return nextCursor || spec.nextCursorPath || fieldKey
        ? {
            items,
            nextCursor:
              nextCursor ??
              (spec.nextCursorPath ? getPath(output, spec.nextCursorPath) : undefined),
          }
        : items
    },
  )
  app.post(
    '/api/integrations/:id/operations/:key/fields',
    {
      schema: {
        ...meta(
          'getDynamicFields',
          'Load dependent input fields from a manifest read operation',
          'build',
        ),
        params: params.extend({ key: name }),
        body: z.object({ inputs: values, connectionId: name.optional(), fieldKey: name }),
      },
    },
    async (req) => {
      const m = need(registry.get(req.params.id)),
        op = need(registry.getOperation(m.id, req.params.key))
      const spec = need(op.dynamicFields)
      if (!op.inputs.some((f) => f.type === 'dynamic' && f.key === req.body.fieldKey))
        return invalid('Unknown dynamic field')
      const source = need(m.actions.find((o) => o.key === spec.operation))
      if (
        source.kind !== 'http' ||
        (source.operation.method !== 'GET' && source.agent?.classification !== 'read')
      )
        return invalid('Expected a read operation')
      const workspaceId = workspace(req),
        { connectionId, inputs } = req.body
      const row =
        m.auth.type === 'none' ? undefined : need(store.connection(workspaceId, connectionId ?? ''))
      if (row && row.integrationId !== m.id) invalid('Incompatible connection')
      const { output } = await request({
        manifest: m,
        operation: source.operation,
        inputs,
        access: { store, workspaceId, connectionId },
        connection: row && store.decrypt(row),
      })
      const fields = getPath(output, spec.itemsPath)
      return spec.format === 'fieldSpec'
        ? z.array(FieldSpecSchema).parse(fields)
        : jsonSchemaToFieldSpec(JsonSchemaLiteSchema.parse(fields))
    },
  )
  app.post(
    '/api/files',
    { schema: meta('uploadFile', 'Upload a workspace file for seven days', 'build') },
    async (req) => {
      const part = need(await req.file(), 'Missing file'),
        data = await part.toBuffer()
      const fileId = id(),
        dir = join(store.config.DATA_DIR, 'files'),
        path = join(dir, fileId)
      mkdirSync(dir, { recursive: true })
      writeFileSync(path, data, { flag: 'wx', mode: 0o600 })
      store.db
        .insert(files)
        .values({
          id: fileId,
          workspaceId: workspace(req),
          name: part.filename,
          mimeType: part.mimetype,
          size: data.length,
          path,
          expiresAt: Date.now() + 7 * 86400000,
        })
        .run()
      return { fileId }
    },
  )
  app.get(
    '/api/files/:id',
    { schema: { ...meta('downloadFile', 'Download an unexpired file'), params } },
    (req, res) => {
      const row = need(store.file(workspace(req), req.params.id))
      return res
        .header(
          'Content-Disposition',
          "attachment; filename*=UTF-8''" + encodeURIComponent(row.name),
        )
        .header('X-Content-Type-Options', 'nosniff')
        .type(row.mimeType)
        .send(readFileSync(row.path))
    },
  )
}
