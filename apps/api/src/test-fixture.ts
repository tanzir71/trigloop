import { mkdtempSync, rmSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { root, loadConfig, randomSecret, workspaces } from '@trigloop/db'
import { mockService } from '@trigloop/mock-service'
import { createServer } from './server'
import type { Values } from '@trigloop/schema'

export async function fixture(
  options: { oauth?: boolean; production?: boolean; development?: boolean } = {},
) {
  const dir = mkdtempSync(join(tmpdir(), 'trigloop-api-'))
  const config = loadConfig({
    NODE_ENV: options.production ? 'production' : options.development ? 'development' : 'test',
    DATA_DIR: dir,
    DATABASE_URL: join(dir, 'test.sqlite'),
    TRIGLOOP_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
    SESSION_SECRET: randomSecret(),
  })
  const mock = mockService()
  const baseUrl = await mock.listen({ host: '127.0.0.1', port: 0 })
  if (options.oauth) {
    config.INTEGRATIONS_DIR = join(dir, 'integrations')
    const folder = join(config.INTEGRATIONS_DIR, 'mockoauth')
    mkdirSync(folder, { recursive: true })
    const mockManifest = readFileSync(join(root, 'fixtures/oauth/mockoauth/manifest.json'), 'utf8')
    writeFileSync(
      join(folder, 'manifest.json'),
      mockManifest.replaceAll('http://127.0.0.1:4100', baseUrl),
    )
  }
  const ctx = await createServer(config)
  const { app, store } = ctx
  const account = { email: 'owner@example.org', password: randomSecret() }
  const signup = await app.inject({ method: 'POST', url: '/api/auth/signup', payload: account })
  if (signup.statusCode !== 200) throw Error('Fixture signup failed')
  const cookie = signup.headers['set-cookie']!.toString().split(';')[0]
  const ws = store.db.select().from(workspaces).get()!.id
  async function call(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    url: string,
    payload?: Values,
    token?: string,
  ) {
    const response = await app.inject({
      method,
      url,
      payload,
      headers: token ? { authorization: 'Bearer ' + token } : { cookie },
    })
    return { status: response.statusCode, body: response.json<Values>(), text: response.body }
  }
  const connect = async () =>
    String(
      (
        await call('POST', '/api/connections', {
          integrationId: 'mockcrm',
          label: 'Local',
          values: { baseUrl, apiKey: 'test-key' },
        })
      ).body.id,
    )
  const create = async () =>
    String((await call('POST', '/api/workflows', { name: 'Test' })).body.id)
  return {
    ...ctx,
    mock,
    baseUrl,
    ws,
    cookie,
    account,
    call,
    connect,
    create,
    close: async () => {
      await Promise.all([app.close(), mock.close()])
      rmSync(dir, { recursive: true, force: true })
    },
  }
}
export const hook = {
  id: 'trigger' as const,
  integrationId: 'core.webhook',
  operationKey: 'catch',
  inputs: {},
}
export const step = (
  integrationId: string,
  operationKey: string,
  inputs: Values = {},
  id = 's1',
  connectionId?: string,
) => ({ id, integrationId, operationKey, inputs, connectionId })
