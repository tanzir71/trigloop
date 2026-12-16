import { writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { loadConfig, randomSecret } from '@trigloop/db'
import { createServer } from '../apps/api/src/server'
import openapiTS, { astToString } from 'openapi-typescript'

const dir = mkdtempSync(join(tmpdir(), 'trigloop-schema-'))
const { app } = await createServer(
  loadConfig({
    NODE_ENV: 'test',
    DATA_DIR: dir,
    DATABASE_URL: ':memory:',
    SESSION_SECRET: randomSecret(),
    TRIGLOOP_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
  }),
)
try {
  const login = await app.inject({
    method: 'POST',
    url: '/api/auth/signup',
    payload: { email: 'schema@example.org', password: randomSecret() },
  })
  const cookie = String(login.headers['set-cookie']).split(';')[0]
  const result = await app.inject({ url: '/api/openapi.json', headers: { cookie } })
  if (result.statusCode !== 200) throw Error('OpenAPI generation failed')
  const api = result.json()
  const ast = await openapiTS(api)
  const operations: Record<string, unknown> = {}
  for (const [path, methods] of Object.entries(api.paths))
    for (const [method, op] of Object.entries(
      methods as Record<
        string,
        { operationId: string; parameters?: { name: string; in: string }[]; requestBody?: unknown }
      >,
    )) {
      operations[op.operationId] = {
        path,
        method: method.toUpperCase(),
        query: (op.parameters ?? []).filter((v) => v.in === 'query').map((v) => v.name),
        body: !!op.requestBody,
      }
    }
  const banner = '// Generated from GET /api/openapi.json by pnpm generate:client.\n'
  writeFileSync('packages/client/src/openapi.d.ts', banner + astToString(ast))
  writeFileSync(
    'packages/client/src/endpoints.ts',
    banner + 'export const endpoints = ' + JSON.stringify(operations, null, 2) + ' as const\n',
  )
} finally {
  await app.close()
  rmSync(dir, { recursive: true, force: true })
}
