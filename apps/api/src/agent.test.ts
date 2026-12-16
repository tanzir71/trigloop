import { beforeAll, afterAll, it, expect } from 'vitest'
import { z } from 'zod'
import { platformOps, exceptions, tools, invoke } from '@trigloop/mcp'
import { endpoints, TrigloopClient, type Operation } from '@trigloop/client'
import { fixture, hook, step } from './test-fixture'
import { auditLog } from '@trigloop/db'

it('opens development approval and OAuth links in Vite and preserves API 404s', async () => {
  const dev = await fixture({ development: true })
  try {
    for (const url of ['/approve/request1', '/connections?connected=abc', '/workflows/abc']) {
      const response = await dev.app.inject({ method: 'GET', url })
      expect(response.statusCode).toBe(302)
      expect(response.headers.location).toBe('http://localhost:5173' + url)
    }
    expect((await dev.app.inject('/api/missing')).statusCode).toBe(404)
  } finally {
    await dev.close()
  }
})

let f: Awaited<ReturnType<typeof fixture>>
beforeAll(async () => {
  f = await fixture()
})
afterAll(() => f.close())
it('covers every live OpenAPI operation with a tool or a documented human, binary or transport exception', async () => {
  const spec = (await f.call('GET', '/api/openapi.json')).body
  const paths = z.record(z.record(z.object({ operationId: z.string() }))).parse(spec.paths)
  const ids = Object.values(paths).flatMap((path) =>
    Object.values(path).map((op) => op.operationId),
  )
  expect(ids.sort()).toEqual(Object.keys(endpoints).sort())
  for (const op of ids)
    expect(platformOps.has(op as Operation) || !!exceptions[op as Operation], op).toBe(true)
  expect(new Set(tools.map((t) => t.name)).size).toBe(tools.length)
})
it('rejects every mutating tool with read scope and rejects revoked tokens', async () => {
  const { body } = await f.call('POST', '/api/tokens', { name: 'Observer', scopes: ['read'] })
  const url = await f.app.listen({ host: '127.0.0.1', port: 0 })
  const client = new TrigloopClient(url, String(body.token))
  for (const t of tools.filter((t) => endpoints[t.operation].method !== 'GET')) {
    await expect(
      invoke(client, t.name, { id: 'id', integrationId: 'mockcrm', stepId: 's', key: 'action' }),
      t.name,
    ).rejects.toMatchObject({ status: 403 })
  }
  await expect(
    invoke(client, 'core.http__request', { url: f.baseUrl + '/echo', method: 'GET' }),
  ).rejects.toMatchObject({ status: 403 })
  await f.call('DELETE', '/api/tokens/' + body.id)
  await expect(client.call('listIntegrations')).rejects.toMatchObject({ status: 401 })
})
it('pins enable approval to the reviewed version and withholds credential material from audit and agent responses', async () => {
  const token = String((await f.call('POST', '/api/tokens', { name: 'Builder' })).body.token)
  const id = await f.create(),
    path = '/api/workflows/' + id
  const definition = {
    version: 1,
    trigger: hook,
    steps: [step('core.http', 'request', { method: 'GET', url: f.baseUrl + '/echo' })],
  }
  await f.call('PUT', path, { name: 'First', definition })
  const first = (await f.call('POST', path + '/enable', undefined, token)).body
  expect(first.status).toBe('pending')
  expect((await f.call('GET', path, undefined, token)).body.webhookUrl).toBeUndefined()
  await f.call('PUT', path, { name: 'Changed', definition })
  expect(
    (await f.call('POST', '/api/approvals/' + first.id + '/decision', { approve: true })).status,
  ).toBe(400)
  expect(f.store.workflow(f.ws, id)?.enabled).toBe(false)
  const second = (await f.call('POST', path + '/enable', undefined, token)).body
  const decision = '/api/approvals/' + second.id + '/decision'
  expect((await f.call('POST', decision, { approve: true }, token)).status).toBe(403)
  expect((await f.call('POST', decision, { approve: true })).status).toBe(200)
  expect((await f.call('POST', decision, { approve: true })).status).toBe(409)
  expect(
    (await f.call('GET', '/api/approvals/' + second.id, undefined, token)).body.payload,
  ).toBeUndefined()
  await f.connect()
  const logs = JSON.stringify(f.store.db.select().from(auditLog).all())
  expect(logs).not.toContain(token)
  expect(logs).not.toContain('test-key')
  expect((await f.call('GET', '/api/integrations/mockcrm', undefined, token)).text).not.toContain(
    'test-key',
  )
})
