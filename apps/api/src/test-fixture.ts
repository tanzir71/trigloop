import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { loadConfig, randomSecret, workspaces } from '@trigloop/db'
import { mockService } from '@trigloop/mock-service'
import { createServer } from './server'
import type { Values } from '@trigloop/schema'

export async function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'trigloop-api-'))
  const config = loadConfig({
    NODE_ENV: 'test',
    DATA_DIR: dir,
    DATABASE_URL: join(dir, 'test.sqlite'),
    TRIGLOOP_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
    SESSION_SECRET: randomSecret(),
  })
  const mock = mockService()
  const baseUrl = await mock.listen({ host: '127.0.0.1', port: 0 })
  const ctx = await createServer(config)
  const { app, store } = ctx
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
      headers: token ? { authorization: 'Bearer ' + token } : {},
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
