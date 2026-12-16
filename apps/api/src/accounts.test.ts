import { it, expect, afterEach, beforeEach, vi } from 'vitest'
import { sessions, users } from '@trigloop/db'
import { enqueueEvent, executePrepared, prepare } from '@trigloop/engine'
import { fixture, hook, step } from './test-fixture'

let f: Awaited<ReturnType<typeof fixture>>
beforeEach(() => {
  vi.stubEnv('MOCK_CLIENT_ID', 'mock-client')
  vi.stubEnv('MOCK_CLIENT_SECRET', 'mock-secret')
})
afterEach(async () => {
  vi.unstubAllEnvs()
  await f?.close()
})

it('hashes passwords and session ids, uses production cookie flags and revokes login on logout', async () => {
  f = await fixture({ production: true })
  const user = f.store.db.select().from(users).get()!
  expect(user.passwordHash).toMatch(/^\$argon2id/)
  expect(f.cookie).not.toContain(f.store.db.select().from(sessions).get()!.id)
  expect((await f.app.inject({ url: '/api/workflows' })).statusCode).toBe(401)
  expect(
    (await f.call('POST', '/api/auth/login', { ...f.account, password: 'incorrect-pass' })).status,
  ).toBe(401)
  const login = await f.app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { ...f.account, email: f.account.email.toUpperCase() },
  })
  expect(login.statusCode).toBe(200)
  const header = String(login.headers['set-cookie'])
  for (const flag of ['HttpOnly', 'SameSite=Lax', 'Secure']) expect(header).toContain(flag)
  expect((await f.call('GET', '/api/auth/me')).body.email).toBe(f.account.email)
  await f.call('POST', '/api/auth/logout')
  expect((await f.call('GET', '/api/workflows')).status).toBe(401)
})
it('prevents cross-workspace reads, updates, deletes, replay and redrive', async () => {
  f = await fixture()
  const id = await f.create(),
    cid = await f.connect(),
    definition = { version: 1, trigger: hook, steps: [] }
  await f.call('PUT', '/api/workflows/' + id, { name: 'Original', definition })
  const run = enqueueEvent(f.store, f.store.workflow(f.ws, id)!, { private: true })!
  const signup = await f.app.inject({
    method: 'POST',
    url: '/api/auth/signup',
    payload: { ...f.account, email: 'other@example.org' },
  })
  const headers = { cookie: String(signup.headers['set-cookie']).split(';')[0] }
  for (const [method, url, payload] of [
    ['GET', '/api/workflows/' + id],
    ['PUT', '/api/workflows/' + id, { name: 'Bad', definition }],
    ['DELETE', '/api/workflows/' + id],
    ['GET', '/api/workflows/' + id + '/runs'],
    ['PATCH', '/api/connections/' + cid, { label: 'Bad' }],
    ['POST', '/api/connections/' + cid + '/test'],
    ['DELETE', '/api/connections/' + cid],
    ['GET', '/api/runs/' + run.id],
    ['POST', '/api/runs/' + run.id + '/replay'],
    ['POST', '/api/runs/' + run.id + '/redrive'],
  ] as const) {
    const res = await f.app.inject({ method, url, headers, payload })
    expect(res.statusCode, url).toBe(404)
  }
  expect((await f.app.inject({ url: '/api/connections', headers })).json()).toEqual([])
  expect(f.store.workflow(f.ws, id)?.name).toBe('Original')
})
it('uses PKCE, consumes state once, resolves account info, refreshes and reconnects', async () => {
  f = await fixture({ oauth: true })
  const headers = { cookie: f.cookie }
  const invite = async (id?: string) => {
    const start = await f.app.inject({
      url: '/api/oauth/mockoauth/start?label=Local' + (id ? '&connectionId=' + id : ''),
      headers,
    })
    expect(start.statusCode, start.body).toBe(302)
    const auth = new URL(String(start.headers.location))
    expect(auth.searchParams.get('code_challenge_method')).toBe('S256')
    const result = await fetch(auth, { redirect: 'manual' })
    const url = new URL(result.headers.get('location')!)
    const callback = () => f.app.inject({ url: url.pathname + url.search, headers })
    const redirect = await callback()
    expect(redirect.statusCode, redirect.body).toBe(302)
    expect((await callback()).statusCode).toBe(400)
    return new URL(String(redirect.headers.location), 'http://localhost').searchParams.get(
      'connected',
    )!
  }
  const cid = await invite()
  const conn = () => f.store.connection(f.ws, cid)!
  expect(conn().label).toBe('Ada Example')
  expect((await f.call('GET', '/api/connections')).text).not.toMatch(
    /initial-access|mock-refresh|mock-secret/,
  )
  expect((await f.call('GET', '/api/integrations/mockoauth')).text).not.toContain('MOCK_CLIENT')
  const action = () =>
    executePrepared(
      prepare(f, f.ws, step('mockoauth', 'account', {}, 'account', cid), {}),
      'test',
      AbortSignal.timeout(5000),
    )
  expect(await action()).toMatchObject({ kind: 'ok', output: { refreshed: false } })
  f.store.saveSecrets(f.ws, cid, { ...f.store.decrypt(conn()), expires_at: Date.now() - 100 })
  expect(await action()).toMatchObject({ kind: 'ok', output: { refreshed: true } })
  expect(f.store.decrypt(conn()).access_token).toBe('mock-access')
  const m = f.registry.get('mockoauth')!
  if (m.auth.type === 'oauth2') m.auth.oauth2.tokenRequestAuth = 'body'
  expect(await invite(cid)).toBe(cid)
  expect(f.store.decrypt(conn()).access_token).toBe('initial-access')
})
