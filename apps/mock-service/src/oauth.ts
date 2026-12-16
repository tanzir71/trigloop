import { randomBytes, createHash } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
const params = z.record(z.string())
export function mockOAuth(app: FastifyInstance) {
  const codes = new Map<string, Record<string, string>>()
  app.get('/oauth/authorize', (req, res) => {
    const q = params.parse(req.query),
      redirect = new URL(q.redirect_uri)
    if (
      !['localhost', '127.0.0.1'].includes(redirect.hostname) ||
      q.client_id !== 'mock-client' ||
      q.code_challenge_method !== 'S256' ||
      !q.code_challenge
    )
      return res.code(400).send({ error: 'invalid_request' })
    const code = randomBytes(24).toString('hex')
    codes.set(code, q)
    redirect.searchParams.set('code', code)
    redirect.searchParams.set('state', q.state)
    return res.redirect(redirect.href)
  })
  const issue = (refresh: boolean) => ({
    access_token: refresh ? 'mock-access' : 'initial-access',
    refresh_token: 'mock-refresh',
    token_type: 'Bearer',
    expires_in: 3600,
    scope: 'read contacts',
  })
  for (const path of ['/oauth/token', '/oauth/refresh'])
    app.post(path, (req, res) => {
      const data = params.parse(req.body)
      const encoded = req.headers.authorization?.match(/^Basic (.+)$/i)?.[1]
      const basic =
        encoded &&
        decodeURIComponent(Buffer.from(encoded, 'base64').toString()) === 'mock-client:mock-secret'
      if (!basic && (data.client_id !== 'mock-client' || data.client_secret !== 'mock-secret'))
        return res.code(401).send({ error: 'invalid_client' })
      if (data.audience !== 'local') return res.code(400).send({ error: 'invalid_request' })
      if (
        data.grant_type === 'refresh_token' &&
        data.refresh_token === 'mock-refresh' &&
        path === '/oauth/refresh'
      )
        return issue(true)
      const pending = codes.get(data.code)
      codes.delete(data.code)
      if (
        !pending ||
        pending.redirect_uri !== data.redirect_uri ||
        pending.code_challenge !==
          createHash('sha256')
            .update(data.code_verifier ?? '')
            .digest('base64url')
      )
        return res.code(400).send({ error: 'invalid_grant' })
      return issue(false)
    })
  app.get('/oauth/account', (req, res) => {
    const token = req.headers.authorization
    if (!['Bearer initial-access', 'Bearer mock-access'].includes(String(token)))
      return res.code(401).send({ error: 'unauthorized' })
    return { name: 'Ada Example', refreshed: token === 'Bearer mock-access' }
  })
  return () => codes.clear()
}
