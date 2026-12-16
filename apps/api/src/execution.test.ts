import { afterEach, beforeEach, it, expect } from 'vitest'
import { eq } from 'drizzle-orm'
import { jobs, runs } from '@trigloop/db'
import { request, enqueueEvent } from '@trigloop/engine'
import { perform } from '@trigloop/worker'
import { fixture, hook, step } from './test-fixture'

let f: Awaited<ReturnType<typeof fixture>>, w: string, c: string
beforeEach(async () => {
  f = await fixture()
  w = await f.create()
  c = await f.connect()
})
afterEach(() => f.close())
const run = async (...steps: ReturnType<typeof step>[]) => {
  const put = await f.call('PUT', '/api/workflows/' + w, {
    name: 'Example',
    definition: { version: 1, trigger: hook, steps },
  })
  expect(put.status, put.text).toBe(200)
  const workflow = f.store.workflow(f.ws, w)!
  return enqueueEvent(f.store, workflow, { name: 'Ada Lovelace' })!.id
}
const lease = () => f.store.queue.lease('one', ['run.execute'])!
const state = (id: string) => f.store.run(f.ws, id)!
const entries = (id: string) => f.store.steps(f.ws, id)
const http = (path: string) =>
  step('core.http', 'request', { method: 'GET', url: f.baseUrl + path })
const format = step(
  'core.formatter',
  'transform',
  { transform: 'text.upper', value: '{{trigger.name}}' },
  'upper',
)
const create = step(
  'mockcrm',
  'create_contact',
  { name: '{{steps.upper.output.value}}', email: 'ada@example.org' },
  'create',
  undefined,
)
function makeDue(jobId: string) {
  f.store.db.update(jobs).set({ runAt: 0, leasedUntil: 0 }).where(eq(jobs.id, jobId)).run()
  f.store.queue.reap()
}
it('maps values from successful steps, filters subsequent actions, and replays the same trigger with the new version', async () => {
  const id = await run(
    format,
    { ...create, connectionId: c },
    step(
      'core.filter',
      'only_continue_if',
      { condition: { field: '{{steps.upper.output.value}}', op: 'eq', value: 'no' } },
      'filter',
    ),
    http('/echo'),
  )
  await perform(f, lease())
  expect(state(id).status).toBe('filtered')
  expect(entries(id)).toHaveLength(3)
  expect(entries(id)[1].output).toMatchObject({ name: 'ADA LOVELACE' })
  const detail = await f.call('GET', '/api/runs/' + id)
  expect(detail.body.steps).toHaveLength(3)
  expect(
    (await f.call('GET', '/api/workflows/' + w + '/runs?status=filtered')).body.items,
  ).toHaveLength(1)
  await f.call('PUT', '/api/workflows/' + w, {
    name: 'Edited',
    definition: { trigger: hook, steps: [], version: 1 },
  })
  const replay = await f.call('POST', '/api/runs/' + id + '/replay')
  expect(state(String(replay.body.id))).toMatchObject({
    replayOf: id,
    triggerEventId: state(id).triggerEventId,
    workflowVersion: state(id).workflowVersion + 1,
  })
})
it.each([
  ['/flaky?failTimes=2', 'success', [1000, 4000]],
  ['/flaky?failTimes=5', 'failed', [1000, 4000]],
  ['/ratelimited', 'success', [2000]],
] as const)('retries %s and records every attempt', async (path, status, times) => {
  const id = await run(http(path)),
    delays: number[] = []
  await perform(f, lease(), { sleep: async (ms) => delays.push(ms) })
  expect(delays).toEqual(times)
  expect(state(id).status).toBe(status)
  expect(entries(id)).toHaveLength(times.length + 1)
  expect(entries(id)[0].error?.message).toContain('HTTP')
})
it.each([true, false])(
  'recovers from a crash without silently resending an unsafe request (idempotent=%s)',
  async (safe) => {
    const id = await run(format, safe ? { ...create, connectionId: c } : http('/echo')),
      job = lease()
    await expect(
      perform(f, job, {
        afterCall: (s) => {
          if (s !== 'upper') throw Error('crash')
        },
      }),
    ).rejects.toThrow('crash')
    expect(entries(id)[1].status).toBe('running')
    expect(state(id).resumeStepIndex).toBe(1)
    makeDue(job.id)
    await perform(f, lease())
    expect(entries(id)).toHaveLength(2)
    expect(entries(id)[1].status).toBe(safe ? 'success' : 'unknown')
    expect(state(id).status).toBe(safe ? 'success' : 'failed')
    const contacts = (
      await f.mock.inject({ url: '/contacts', headers: { 'x-api-key': 'test-key' } })
    ).json()
    expect(contacts.items).toHaveLength(safe ? 1 : 0)
  },
)
it.each([true, false])(
  'defers long waits without occupying a worker and pins the definition (delay=%s)',
  async (delay) => {
    const id = await run(
      delay
        ? step('core.delay', 'delay_for', { amount: 2, unit: 'minutes' })
        : http('/ratelimited?wait=90'),
      format,
    )
    const job = lease()
    await perform(f, job)
    expect(state(id).resumeStepIndex).toBe(delay ? 1 : 0)
    expect(lease()).toBeUndefined()
    expect(f.store.db.select().from(jobs).where(eq(jobs.id, job.id)).get()!.runAt).toBeGreaterThan(
      Date.now() + 80000,
    )
    await f.call('PUT', '/api/workflows/' + w, {
      name: 'Edited',
      definition: { trigger: hook, version: 1, steps: [] },
    })
    makeDue(job.id)
    await perform(f, lease())
    expect(state(id).status).toBe('success')
    expect(entries(id).at(-1)?.output).toEqual({ value: 'ADA LOVELACE' })
  },
)
it('redacts a credential echoed in the response body, headers, and raw exchange', async () => {
  const m = f.registry.get('mockcrm')!
  m.actions.push({
    kind: 'http',
    key: 'echo',
    name: 'Echo',
    description: '',
    inputs: [],
    operation: {
      method: 'POST',
      url: '/echo',
      body: { type: 'json', value: { nested: ['{{connection.apiKey}}'] } },
    },
  })
  const id = await run(step('mockcrm', 'echo', {}, 'echo', c))
  await perform(f, lease())
  expect(state(id).status).toBe('success')
  const raw = JSON.stringify(f.store.sqlite.prepare('SELECT * FROM step_runs').all())
  expect(raw).toContain('[redacted]')
  expect(raw).not.toContain('test-key')
})
it('paginates and maps three pages, and rejects a 200 with a failed expect rule', async () => {
  const m = f.registry.get('mockcrm')!,
    connection = { baseUrl: f.baseUrl, apiKey: 'test-key' }
  for (let i = 0; i < 5; i++)
    await f.mock.inject({
      method: 'POST',
      url: '/contacts',
      headers: { 'x-api-key': 'test-key' },
      payload: { name: 'name' + i },
    })
  const output = await request({
    manifest: m,
    inputs: {},
    connection,
    operation: {
      method: 'GET',
      url: '/contacts',
      query: { limit: '2' },
      paginate: {
        type: 'cursor',
        cursorPath: 'body.nextCursor',
        param: 'cursor',
        itemsPath: 'items',
      },
      output: { map: { label: '{{response.body.name}}' } },
    },
  })
  expect(output.output).toEqual([4, 3, 2, 1, 0].map((i) => ({ label: 'name' + i })))
  if (m.auth.type !== 'apiKey') throw Error()
  await expect(
    request({
      manifest: m,
      inputs: {},
      connection: { ...connection, apiKey: 'wrong' },
      operation: m.auth.test!,
    }),
  ).rejects.toThrow('MockCRM rejected')
})
it('uses encrypted session tokens and streams workspace file references into multipart requests', async () => {
  const manifest = structuredClone(f.registry.get('mockcrm')!)
  manifest.auth = {
    type: 'session',
    fields: [],
    session: {
      operation: { method: 'POST', url: '/login' },
      tokenPath: 'token',
      expiresInPath: 'expiresIn',
    },
    apply: { headers: { authorization: 'Bearer {{connection.session.token}}' } },
  }
  const args = {
    manifest,
    inputs: {},
    connection: { baseUrl: f.baseUrl },
    access: { store: f.store, workspaceId: f.ws, connectionId: c },
  }
  const echo = await request({ ...args, operation: { method: 'GET', url: '/echo' } })
  expect(JSON.stringify(echo)).not.toContain('mock-session-token')
  const connection = f.store.decrypt(f.store.connection(f.ws, c)!)
  expect(connection.session).toMatchObject({ token: 'mock-session-token' })
  const file = await request({ ...args, connection, operation: { method: 'GET', url: '/file' } })
  expect(file.output).toMatchObject({ size: 15 })
  const upload = await request({
    ...args,
    connection,
    inputs: { ref: file.output },
    operation: {
      method: 'POST',
      url: '/echo',
      body: { type: 'multipart', parts: { file: { file: '{{inputs.ref}}' } } },
    },
  })
  expect(upload.output).toMatchObject({ body: { size: expect.any(Number) } })
})
it('tests one step without creating a run, then uses its output in the next test', async () => {
  const steps = [
    step('core.formatter', 'transform', { transform: 'text.lower', value: 'TEST' }),
    step(
      'core.formatter',
      'transform',
      { transform: 'text.trim', value: '{{steps.s1.output.value}}' },
      's2',
    ),
  ]
  await f.call('PUT', '/api/workflows/' + w, {
    name: 'Tests',
    definition: { trigger: hook, version: 1, steps },
  })
  for (const s of steps) {
    const res = await f.call('POST', '/api/workflows/' + w + '/steps/' + s.id + '/test')
    expect(res.body.output, res.text).toEqual({ value: 'test' })
  }
  expect(f.store.db.select().from(runs).all()).toEqual([])
})
it('redrives only dead execution jobs', async () => {
  const id = await run(format),
    path = '/api/runs/' + id + '/redrive'
  expect((await f.call('POST', path)).status).toBe(400)
  f.store.db.update(jobs).set({ status: 'dead', attempts: 5 }).run()
  expect((await f.call('POST', path)).status).toBe(200)
  await perform(f, lease())
  expect(state(id).status).toBe('success')
})
