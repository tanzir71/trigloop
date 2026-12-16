import { and, eq, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { users, workspaces, apiTokens, auditLog, hash, randomSecret } from '@trigloop/db'
import { type Context, ApiError, scopeSchema, meta, name, params, need, workspace } from './context'

export function auth({ app, store }: Context) {
  const { db, config } = store
  const rates = new Map<string, { count: number; until: number }>()
  const dev =
    config.NODE_ENV !== 'production'
      ? store.atomic(() => {
          const email = 'dev@trigloop.local'
          let user = db.select().from(users).where(eq(users.email, email)).get()
          if (!user)
            user = db.insert(users).values({ email, passwordHash: 'disabled' }).returning().get()
          let ws = db.select().from(workspaces).where(eq(workspaces.ownerUserId, user.id)).get()
          if (!ws)
            ws = db
              .insert(workspaces)
              .values({ ownerUserId: user.id, name: 'Development' })
              .returning()
              .get()
          return { userId: user.id, workspaceId: ws.id, scopes: scopeSchema.options }
        })
      : undefined
  app.addHook('onRequest', async (req) => {
    const scope = (req.routeOptions.schema as Record<string, unknown> | undefined)?.['x-scope']
    if (scope === 'public' || !req.routeOptions.url) return
    const header = req.headers.authorization
    if (header !== undefined) {
      if (!header.startsWith('Bearer tl_')) throw new ApiError(401, 'Invalid token', 'UNAUTHORIZED')
      const token = db
        .select()
        .from(apiTokens)
        .where(eq(apiTokens.tokenHash, hash(header.slice(7))))
        .get()
      if (!token || token.revokedAt || (token.expiresAt && token.expiresAt <= Date.now()))
        throw new ApiError(401, 'Invalid token', 'UNAUTHORIZED')
      let rate = rates.get(token.id)
      if (!rate || rate.until <= Date.now())
        rates.set(token.id, (rate = { count: 0, until: Date.now() + 60000 }))
      if (++rate.count > 120) throw new ApiError(429, 'Rate limit exceeded', 'RATE_LIMIT')
      req.actor = {
        workspaceId: token.workspaceId,
        userId: token.userId,
        tokenId: token.id,
        scopes: token.scopes,
      }
      if (scope === 'session' || (scope !== 'token' && !token.scopes.includes(String(scope))))
        throw new ApiError(403, 'Insufficient scope', 'FORBIDDEN')
      db.update(apiTokens).set({ lastUsedAt: Date.now() }).where(eq(apiTokens.id, token.id)).run()
    } else {
      if (!dev || scope === 'token') throw new ApiError(401, 'Sign in required', 'UNAUTHORIZED')
      req.actor = dev
    }
  })
  app.addHook('onSend', async (req, res, payload) => {
    if (
      req.actor &&
      res.statusCode < 400 &&
      (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) || req.actor.tokenId)
    ) {
      const { tokenId, userId, workspaceId } = req.actor
      const action = req.routeOptions.schema?.operationId ?? req.method
      db.insert(auditLog)
        .values({
          workspaceId,
          actor: tokenId ? 'token:' + tokenId : 'user:' + userId,
          action,
          targetType: req.routeOptions.url?.split('/')[2] ?? 'api',
          targetId: (req.params as Record<string, string>)?.id ?? null,
        })
        .run()
    }
    return payload
  })
  app.post(
    '/api/tokens',
    {
      schema: {
        ...meta('createToken', 'Issue a scoped API token once', 'session'),
        body: z.object({
          name,
          scopes: z.array(scopeSchema).min(1).default(['read', 'build', 'run']),
          expiresInDays: z.number().int().positive().max(3650).optional(),
        }),
      },
    },
    (req) => {
      const token = 'tl_' + randomSecret(),
        { name, scopes, expiresInDays } = req.body
      const { id } = db
        .insert(apiTokens)
        .values({
          workspaceId: workspace(req),
          userId: req.actor.userId,
          tokenHash: hash(token),
          prefix: token.slice(0, 8),
          name,
          scopes,
          expiresAt: expiresInDays ? Date.now() + expiresInDays * 86400000 : null,
        })
        .returning()
        .get()
      return { id, token }
    },
  )
  app.get(
    '/api/tokens',
    { schema: meta('listTokens', 'List active tokens without their credentials', 'session') },
    (req) =>
      db
        .select()
        .from(apiTokens)
        .where(and(eq(apiTokens.workspaceId, workspace(req)), isNull(apiTokens.revokedAt)))
        .all()
        .map(({ tokenHash: _hash, ...t }) => t),
  )
  app.delete(
    '/api/tokens/:id',
    { schema: { ...meta('revokeToken', 'Revoke a token', 'session'), params } },
    (req) => {
      need(
        db
          .update(apiTokens)
          .set({ revokedAt: Date.now() })
          .where(and(eq(apiTokens.workspaceId, workspace(req)), eq(apiTokens.id, req.params.id)))
          .returning()
          .get(),
      )
      return { ok: true }
    },
  )
}
