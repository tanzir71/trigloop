import { z } from 'zod'
import { beforeAll, afterAll, test, expect } from 'vitest'
import SwaggerParser from '@apidevtools/swagger-parser'
import { auditLog, connections } from '@trigloop/db'
import { fixture, hook, step } from './test-fixture'
let f: Awaited<ReturnType<typeof fixture>>
beforeAll(async () => {
  f = await fixture()
})
afterAll(() => f.close())
test('lists manifests and hides environment bindings', async () => {
  const list = await f.call('GET', '/api/integrations')
  expect(list.body).toHaveLength(8)
  for (const { id } of list.body as unknown as { id: string }[]) {
    const r = await f.call('GET', '/api/integrations/' + id)
    expect(r.status).toBe(200)
    expect(r.text).not.toMatch(/client(Id|Secret)Env/)
  }
})
test('seals credentials, keeps saved placeholders and checks expected response bodies', async () => {
  const id = await f.connect()
  const row = f.store.connection(f.ws, id)!
  expect(row.enc.includes(Buffer.from('test-key'))).toBe(false)
  expect(f.store.decrypt(row).apiKey).toBe('test-key')
  const list = await f.call('GET', '/api/connections')
  expect(list.body).toMatchObject([{ values: { apiKey: { __secret: 'set' } } }])
  expect(list.text).not.toContain('test-key')
  await f.call('PATCH', '/api/connections/' + id, {
    label: 'Renamed',
    values: { apiKey: { __secret: 'set' } },
  })
  expect((await f.call('POST', '/api/connections/' + id + '/test')).body.ok).toBe(true)
  const bad = await f.call('POST', '/api/connections/test', {
    integrationId: 'mockcrm',
    values: { baseUrl: f.baseUrl, apiKey: 'incorrect' },
  })
  expect(bad.body.ok).toBe(false)
  expect(bad.text).not.toContain('incorrect')
  expect(JSON.stringify(f.store.db.select().from(connections).all())).not.toContain('test-key')
  expect(JSON.stringify(f.store.db.select().from(auditLog).all())).not.toContain('test-key')
})
test('validates operations, field types, connections and required fields at enable', async () => {
  const id = await f.create(),
    route = '/api/workflows/' + id
  for (const action of [
    step('missing', 'abc'),
    step('core.http', 'missing'),
    step('core.http', 'request', { url: 4 }),
    step('mockcrm', 'create_contact', {}, 's1', 'foreign'),
  ]) {
    const r = await f.call('PUT', route, {
      name: 'Example',
      definition: { version: 1, trigger: hook, steps: [action] },
    })
    expect(r.status, r.text).toBe(400)
  }
  const draft = await f.call('PUT', route, {
    name: 'Example',
    definition: { version: 1, trigger: hook, steps: [step('core.http', 'request')] },
  })
  expect(draft.status, draft.text).toBe(200)
  expect((await f.call('POST', route + '/enable')).status).toBe(400)
})
test('read token cannot mutate or create a successful audit entry', async () => {
  const { body } = await f.call('POST', '/api/tokens', { name: 'Read', scopes: ['read'] })
  const id = await f.create(),
    token = String(body.token)
  const count = () => f.store.db.select().from(auditLog).all().length
  const before = count()
  expect(
    (
      await f.call(
        'PUT',
        '/api/workflows/' + id,
        { name: 'X', definition: { version: 1, steps: [] } },
        token,
      )
    ).status,
  ).toBe(403)
  expect(count()).toBe(before)
  expect((await f.call('GET', '/api/workflows', undefined, token)).status).toBe(200)
  expect((await f.call('POST', '/api/connections', {}, token)).status).toBe(403)
  await f.call('DELETE', '/api/tokens/' + body.id)
  expect((await f.call('GET', '/api/workflows', undefined, token)).status).toBe(401)
})
test('publishes a valid 3.1 document with named and described operations', async () => {
  const r = await f.call('GET', '/api/openapi.json')
  const spec = await SwaggerParser.validate(JSON.parse(r.text))
  expect(r.body.openapi).toBe('3.1.0')
  const operations = Object.values(spec.paths ?? {}).flatMap((path) => Object.values(path ?? {}))
  const ids = new Set<string>()
  for (const item of operations) {
    const op = z.object({ operationId: z.string(), description: z.string() }).parse(item)
    expect(op.operationId).toBeTruthy()
    expect(op.description).toBeTruthy()
    ids.add(op.operationId)
  }
  expect(ids.size).toBe(operations.length)
  expect(ids.size).toBeGreaterThanOrEqual(22)
})
