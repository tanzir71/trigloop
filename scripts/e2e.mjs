import process from 'node:process'
import { mkdtempSync, cpSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomBytes } from 'node:crypto'
const dir = mkdtempSync(join(tmpdir(), 'trigloop-e2e-'))
const registry = join(dir, 'integrations')
cpSync('integrations', registry, { recursive: true })
cpSync('fixtures/new-integration', join(registry, 'notely'), { recursive: true })
Object.assign(process.env, {
  PUBLIC_BASE_URL: 'http://localhost:46101',
  PORT: '46101',
  DATA_DIR: dir,
  INTEGRATIONS_DIR: registry,
  DATABASE_URL: join(dir, 'test.sqlite'),
  TRIGLOOP_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
  SESSION_SECRET: randomBytes(32).toString('hex'),
  TRIGLOOP_MOCK: 'true',
  MOCK_PORT: '46102',
  TRIGLOOP_BOOTSTRAP: 'false',
  TRIGLOOP_ALLOW_AGENT_INTEGRATIONS: 'false',
})
process.on('exit', () => rmSync(dir, { recursive: true, force: true }))
await import('./start.mjs')
