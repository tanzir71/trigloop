import { eq, gt, and } from 'drizzle-orm'
import { z } from 'zod'
import argon2 from 'argon2'
import type { FastifyRequest } from 'fastify'
import { users, sessions, workspaces, randomSecret, hash, type Store } from '@trigloop/db'
import { type Context, scopeSchema, meta, ApiError, need } from './context'

const login = z
  .object({
    email: z.string().trim().toLowerCase().email().max(254),
    password: z.string().min(8).max(512),
  })
  .strict()
const cookie = 'tl_session',
  lifetime = 30 * 86400000
const denied = () => new ApiError(401, 'Email or password incorrect', 'UNAUTHORIZED')
function sessionId(req: FastifyRequest) {
  const raw = req.cookies[cookie]
  if (!raw) return
  const signed = req.unsignCookie(raw)
  if (signed.valid && signed.value) return hash(signed.value)
}
export function sessionActor(store: Store, req: FastifyRequest) {
  const key = sessionId(req)
  if (!key) return
  const ws = store.db
    .select({ userId: sessions.userId, workspaceId: workspaces.id })
    .from(sessions)
    .innerJoin(workspaces, eq(sessions.userId, workspaces.ownerUserId))
    .where(and(eq(sessions.id, key), gt(sessions.expiresAt, Date.now())))
    .get()
  if (ws) return { ...ws, scopes: scopeSchema.options }
}
export function accountRoutes({ app, store }: Context) {
  const { db } = store
  const attempts = new Map<string, { count: number; until: number }>()
  for (const signup of [true, false]) {
    const action = signup ? 'signup' : 'login'
    app.post(
      '/api/auth/' + action,
      {
        schema: {
          ...meta(
            action,
            signup ? 'Create a personal workspace' : 'Sign in to a workspace',
            'public',
          ),
          body: login,
        },
      },
      async (req, res) => {
        const { email, password } = req.body
        let rate = attempts.get(req.ip)
        if (!rate || rate.until <= Date.now())
          attempts.set(req.ip, (rate = { until: Date.now() + 60000, count: 0 }))
        if (++rate.count > 30) throw new ApiError(429, 'Try again in a minute', 'RATE_LIMIT')
        let user = db.select().from(users).where(eq(users.email, email)).get()
        if (signup) {
          const passwordHash = await argon2.hash(password, { type: argon2.argon2id })
          user = store.atomic(() => {
            const fresh = db
              .insert(users)
              .values({ email, passwordHash })
              .onConflictDoNothing()
              .returning()
              .get()
            if (!fresh)
              throw new ApiError(409, 'An account with this email already exists', 'ACCOUNT_EXISTS')
            db.insert(workspaces).values({ ownerUserId: fresh.id, name: 'Personal' }).run()
            return fresh
          })
        } else if (
          !user ||
          !user.passwordHash.startsWith('$argon2id$') ||
          !(await argon2.verify(user.passwordHash, password))
        )
          throw denied()
        const workspace = need(
          db.select().from(workspaces).where(eq(workspaces.ownerUserId, user.id)).get(),
        )
        const token = randomSecret(),
          expiresAt = Date.now() + lifetime
        db.insert(sessions)
          .values({ id: hash(token), userId: user.id, expiresAt })
          .run()
        res.setCookie(cookie, token, {
          signed: true,
          path: '/',
          httpOnly: true,
          sameSite: 'lax',
          secure: store.config.NODE_ENV === 'production',
          maxAge: lifetime / 1000,
        })
        req.actor = { userId: user.id, workspaceId: workspace.id, scopes: scopeSchema.options }
        return { id: user.id, email, workspaceId: workspace.id }
      },
    )
  }
  app.get(
    '/api/auth/me',
    { schema: meta('getAccount', 'Read account, workspace and current authorization scopes') },
    (req) => {
      const user = need(db.select().from(users).where(eq(users.id, req.actor.userId)).get())
      return {
        id: user.id,
        email: user.email,
        workspaceId: req.actor.workspaceId,
        scopes: req.actor.scopes,
      }
    },
  )
  app.post(
    '/api/auth/logout',
    { schema: meta('logout', 'Revoke the current session', 'session') },
    (req, res) => {
      db.delete(sessions)
        .where(eq(sessions.id, sessionId(req)!))
        .run()
      res.clearCookie(cookie, { path: '/' })
      return { ok: true }
    },
  )
}
