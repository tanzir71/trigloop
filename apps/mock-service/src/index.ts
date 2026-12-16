import { mockOAuth } from './oauth'
import Fastify from 'fastify'
import { createHmac } from 'node:crypto'
import { z } from 'zod'
import { pathToFileURL } from 'node:url'
const Query = z.record(z.string())
const Hook = z.object({
  url: z.string().url(),
  secret: z.string().optional(),
  events: z.array(z.string()),
})
export function mockService() {
  const app = Fastify({ logger: false, bodyLimit: 12 * 1024 * 1024 })
  const contacts = new Map<string, Record<string, unknown>>(),
    keys = new Map<string, string>(),
    hooks = new Map<string, z.infer<typeof Hook>>()
  const calls = new Map<string, number>()
  let counter = 0,
    last = 0
  app.addContentTypeParser(/^multipart\/form-data/, { parseAs: 'buffer' }, (_req, body, done) =>
    done(null, { size: body.length }),
  )
  app.addContentTypeParser(
    'application/x-www-form-urlencoded',
    { parseAs: 'string' },
    (_req, body, done) => done(null, Object.fromEntries(new URLSearchParams(String(body)))),
  )
  const resetOAuth = mockOAuth(app)
  app.post('/__reset', () => {
    resetOAuth()
    for (const m of [contacts, keys, hooks, calls]) m.clear()
    last = counter = 0
    return { ok: true }
  })
  app.addHook('preHandler', async (req, res) => {
    if (
      /^\/(contacts|owners|webhooks)(\/|\?|$)/.test(req.url) &&
      req.headers['x-api-key'] !== 'test-key' &&
      req.headers.authorization !== 'Bearer mock-access'
    )
      return res.code(401).send({ ok: false })
  })
  app.get('/me', (req) => ({
    ok:
      req.headers['x-api-key'] === 'test-key' || req.headers.authorization === 'Bearer mock-access',
  }))
  function page<T>(items: T[], query: Record<string, string>, size: number) {
    const from = Number(query.cursor ?? query.offset ?? 0),
      to = from + Number(query.limit ?? size)
    return { items: items.slice(from, to), nextCursor: to < items.length ? String(to) : '' }
  }
  app.get('/contacts', (req) => {
    const query = Query.parse(req.query)
    return page(
      [...contacts.values()]
        .reverse()
        .filter((c) => !query.since || String(c.createdAt) > query.since),
      query,
      50,
    )
  })
  app.post('/contacts', async (req, res) => {
    const key = String(req.headers['idempotency-key'] ?? '')
    if (key && keys.has(key)) return contacts.get(keys.get(key)!)
    const id = 'c_' + ++counter
    last = Math.max(Date.now(), last + 1)
    const contact = {
      ...z.record(z.unknown()).parse(req.body),
      id,
      createdAt: new Date(last).toISOString(),
    }
    contacts.set(id, contact)
    if (key) keys.set(key, id)
    const body = JSON.stringify(contact)
    await Promise.all(
      [...hooks.values()].map(async (hook) => {
        const signature = createHmac('sha256', hook.secret ?? '')
          .update(body)
          .digest('hex')
        await fetch(hook.url, {
          method: 'POST',
          body,
          headers: {
            'content-type': 'application/json',
            'x-mock-signature': 'sha256=' + signature,
          },
          signal: AbortSignal.timeout(4000),
        }).catch(() => undefined)
      }),
    )
    return res.code(201).send(contact)
  })
  app.delete('/contacts/:id', (req) => ({ deleted: contacts.delete(Query.parse(req.params).id) }))
  app.get('/owners', (req) => {
    const query = Query.parse(req.query)
    return page(
      ['Sam Rivera', 'Taylor Jones', 'Jordan Lee', 'Riley Singh']
        .map((name, i) => ({ name, id: 'o_' + (i + 1) }))
        .filter((o) => o.name.toLowerCase().includes((query.q ?? '').toLowerCase())),
      query,
      2,
    )
  })
  app.all('/echo', (req) => ({
    method: req.method,
    headers: req.headers,
    query: req.query,
    body: req.body,
  }))
  app.get('/file', (_req, res) =>
    res.type('application/octet-stream').send(Buffer.from('an offline file')),
  )
  app.post('/login', () => ({ token: 'mock-session-token', expiresIn: 3600 }))
  app.get('/flaky', (req, res) => {
    const q = Query.parse(req.query),
      n = (calls.get(q.key) ?? 0) + 1
    calls.set(q.key, n)
    return res.code(n <= Number(q.failTimes ?? 2) ? 503 : 200).send({ attempt: n })
  })
  app.get('/ratelimited', (req, res) => {
    const key = 'rate:' + Query.parse(req.query).key
    if (calls.has(key)) return { ok: true }
    calls.set(key, 1)
    return res
      .code(429)
      .header('Retry-After', Query.parse(req.query).wait ?? '2')
      .send({ ok: false })
  })
  app.post('/webhooks', (req) => {
    const id = 'w_' + ++counter
    hooks.set(id, Hook.parse(req.body))
    return { id }
  })
  app.get('/webhooks', () => ({ items: [...hooks.keys()] }))
  app.get('/webhooks/:id', (req, res) => {
    const id = Query.parse(req.params).id
    return hooks.has(id) ? { id } : res.code(404).send({ ok: false })
  })
  app.delete('/webhooks/:id', (req, res) =>
    res.code(hooks.delete(Query.parse(req.params).id) ? 204 : 404).send(),
  )
  return app
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await mockService().listen({ host: '127.0.0.1', port: Number(process.env.MOCK_PORT ?? 4100) })
