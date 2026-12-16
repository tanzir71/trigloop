import { createHmac } from 'node:crypto'
import { afterEach, beforeEach, it, expect, vi } from 'vitest'
import { eq } from 'drizzle-orm'
import { jobs, runs, triggerEvents, triggerState } from '@trigloop/db'
import { perform } from '@trigloop/worker'
import { fixture, hook, step } from './test-fixture'
import type { Values } from '@trigloop/schema'

let f: Awaited<ReturnType<typeof fixture>>, w: string, path: string
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  f = await fixture()
  w = await f.create()
  path = '/api/workflows/' + w
})
afterEach(async () => {
  vi.useRealTimers()
  await f.close()
})
async function save(trigger: Values, steps: Values[] = []) {
  const put = await f.call('PUT', path, {
    name: 'Trigger',
    definition: { version: 1, trigger, steps },
  })
  expect(put.status, put.text).toBe(200)
  return put
}
const enable = async () => {
  const res = await f.call('POST', path + '/enable')
  expect(res.status, res.text).toBe(200)
  return res
}
const count = () => f.store.db.select().from(runs).all().length
async function processJob(type: string) {
  const job = f.store.queue.lease('test', [type])
  expect(job).toBeDefined()
  await perform(f, job!)
}
const headers = { 'x-api-key': 'test-key' }
async function contact(name: string) {
  const res = await f.mock.inject({ method: 'POST', url: '/contacts', headers, payload: { name } })
  expect(res.statusCode).toBe(201)
}
it('long-polls a webhook, removes credentials, then runs the workflow and rejects disabled hooks', async () => {
  const saved = await save(hook, [
    step('core.formatter', 'transform', {
      transform: 'text.upper',
      value: '{{trigger.body.name}}',
    }),
  ])
  const url = new URL(String(saved.body.webhookUrl)).pathname
  expect((await f.call('POST', url, { name: 'Ada' })).status).toBe(404)
  await enable()
  expect((await f.call('POST', url + 'wrong', {})).status).toBe(404)
  const waiting = f.call('POST', path + '/trigger/test')
  const response = await f.app.inject({
    method: 'POST',
    url,
    headers: { authorization: 'dummy-header', cookie: 'sid=cookie-value' },
    payload: { name: 'Ada' },
  })
  expect(response.statusCode, response.body).toBe(200)
  const data = await waiting
  expect(data.body.output).toMatchObject({ body: { name: 'Ada' } })
  expect(data.text).not.toMatch(/dummy-header|cookie-value/)
  await processJob('run.execute')
  const detail = await f.call('GET', '/api/runs/' + response.json().runId)
  expect(detail.body).toMatchObject({ status: 'success', steps: [{ output: { value: 'ADA' } }] })
  await f.call('POST', path + '/disable')
  expect((await f.call('POST', url, {})).status).toBe(404)
})
it('verifies raw bytes, deduplicates deliveries, and responds with the configured challenge and status', async () => {
  const secret = 'private-signature'
  const spec = f.registry.getOperation('core.webhook', 'catch_signed')!
  if (spec.kind !== 'webhook') throw Error()
  spec.challenge = { queryParam: 'hub.challenge', respondWith: 'echo' }
  spec.respond = { status: 202, body: { ok: true } }
  const put = await save({ ...hook, operationKey: spec.key, inputs: { signingSecret: secret } })
  expect(put.text).not.toContain(secret)
  const url = new URL(String((await enable()).body.webhookUrl)).pathname
  expect((await f.app.inject({ url: url + '?hub.challenge=abc' })).body).toBe('abc')
  const payload = '{ "id": "event_1" }'
  const send = (value: string) =>
    f.app.inject({
      method: 'PUT',
      url,
      payload,
      headers: { 'content-type': 'application/json', 'x-signature-256': value },
    })
  expect((await send('bad')).statusCode).toBe(401)
  for (let i = 0; i < 2; i++)
    expect(
      (await send('sha256=' + createHmac('sha256', secret).update(payload).digest('hex')))
        .statusCode,
    ).toBe(202)
  expect(count()).toBe(1)
  expect(JSON.stringify(f.store.db.select().from(runs).all())).not.toContain(secret)
})
it('fires at five minute boundaries and invalidates jobs on disable', async () => {
  const start = Date.parse('2026-01-01T08:00:00Z')
  vi.setSystemTime(start)
  await save(step('core.schedule', 'cron', { cron: '*/5 * * * *' }, 'trigger'))
  await enable()
  expect((await f.call('POST', path + '/trigger/test')).body.output).toMatchObject({
    firedAt: new Date(start).toISOString(),
  })
  for (const n of [1, 2]) {
    vi.setSystemTime(start + n * 300000 - 1)
    expect(f.store.queue.lease('test', ['trigger.schedule'])).toBeUndefined()
    vi.setSystemTime(start + n * 300000)
    await processJob('trigger.schedule')
    expect(count()).toBe(n)
  }
  vi.setSystemTime(start + 900000)
  const stale = f.store.queue.lease('test', ['trigger.schedule'])!
  await f.call('POST', path + '/disable')
  await perform(f, stale)
  expect(count()).toBe(2)
  expect(f.store.queue.lease('test', ['trigger.schedule'])).toBeUndefined()
})
it('primes the cursor, then emits only new contacts oldest first', async () => {
  await contact('Old')
  await save(step('mockcrm', 'new_contact', {}, 'trigger', await f.connect()))
  expect((await f.call('POST', path + '/trigger/test')).body.output).toMatchObject({ name: 'Old' })
  await enable()
  expect(count()).toBe(0)
  await contact('One')
  await contact('Two')
  for (let i = 0; i < 2; i++) {
    vi.setSystemTime(Date.now() + 60001)
    await processJob('trigger.poll')
    expect(count()).toBe(2)
  }
  const events = f.store.db.select().from(triggerEvents).orderBy(triggerEvents.id).all()
  expect(events.map((e) => e.payload.name)).toEqual(['One', 'Two'])
  expect(f.store.db.select().from(triggerState).get()?.cursor.value).toBe(
    events[1].payload.createdAt,
  )
})
it('registers, verifies, repairs and removes a subscription with the local CRM', async () => {
  f.store.config.PUBLIC_BASE_URL = await f.app.listen({ host: '127.0.0.1', port: 0 })
  const list = async () =>
    (await f.mock.inject({ url: '/webhooks', headers })).json<{ items: string[] }>().items
  await save(step('mockcrm', 'contact_created', {}, 'trigger', await f.connect()))
  await enable()
  expect(await list()).toHaveLength(1)
  await contact('One')
  expect(count()).toBe(1)
  await f.mock.inject({ method: 'DELETE', url: '/webhooks/' + (await list())[0], headers })
  vi.setSystemTime(Date.now() + 86400001)
  await processJob('trigger.webhookCheck')
  expect(await list()).toHaveLength(1)
  await contact('Two')
  expect(count()).toBe(2)
  expect((await f.call('POST', path + '/disable')).status).toBe(200)
  expect(await list()).toEqual([])
  await enable()
  await f.call('DELETE', path)
  expect(await list()).toEqual([])
  expect(f.store.db.select().from(jobs).where(eq(jobs.status, 'leased')).all()).toHaveLength(0)
})
it('leaves a workflow off if the provider rejects the subscription', async () => {
  const connection = await f.connect()
  f.store.saveSecrets(f.ws, connection, { baseUrl: f.baseUrl, apiKey: 'bad-key' })
  await save(step('mockcrm', 'contact_created', {}, 'trigger', connection))
  const reply = await f.call('POST', path + '/enable')
  expect(reply.status).toBe(400)
  expect(reply.text).toContain('401')
  expect(reply.text).not.toContain('bad-key')
  expect(f.store.workflow(f.ws, w)?.enabled).toBe(false)
})
