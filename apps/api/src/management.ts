import { z } from 'zod'
import { eq, and, desc, lt } from 'drizzle-orm'
import { workspaces, auditLog, root } from '@trigloop/db'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { meta, workspace, type Context, name, need } from './context'

export function managementRoutes({ store, app }: Context) {
  const { db } = store
  app.get(
    '/api/workspace',
    { schema: meta('getWorkspace', 'Inspect workspace permissions for workflow activation') },
    (req) =>
      need(
        db
          .select()
          .from(workspaces)
          .where(eq(workspaces.id, workspace(req)))
          .get(),
      ),
  )
  app.patch(
    '/api/workspace',
    {
      schema: {
        ...meta(
          'updateWorkspace',
          'Set agent activation permissions as the workspace owner',
          'session',
        ),
        body: z.object({ agentsCanEnableWorkflows: z.boolean() }),
      },
    },
    (req) =>
      db
        .update(workspaces)
        .set(req.body)
        .where(eq(workspaces.id, workspace(req)))
        .returning()
        .get(),
  )
  app.get(
    '/api/audit',
    {
      schema: {
        ...meta('listAudit', 'Review workspace activity and filter by actor'),
        querystring: z.object({
          actor: name.optional(),
          cursor: name.optional(),
          limit: z.coerce.number().int().min(1).max(100).default(50),
        }),
      },
    },
    (req) => {
      const { actor, cursor, limit } = req.query
      const items = db
        .select()
        .from(auditLog)
        .where(
          and(
            eq(auditLog.workspaceId, workspace(req)),
            actor ? eq(auditLog.actor, actor) : undefined,
            cursor ? lt(auditLog.id, cursor) : undefined,
          ),
        )
        .orderBy(desc(auditLog.id))
        .limit(limit + 1)
        .all()
      return {
        items: items.slice(0, limit),
        nextCursor: items.length > limit ? items[limit - 1].id : undefined,
      }
    },
  )
  app.get(
    '/api/docs/manifest-spec',
    { schema: meta('getManifestSpec', 'Read the manifest authoring contract') },
    () => ({
      markdown: readFileSync(join(root, 'docs/handover/03-integration-manifest.md'), 'utf8'),
    }),
  )
}
