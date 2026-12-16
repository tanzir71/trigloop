import process from 'node:process'
import { URL } from 'node:url'
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('..', import.meta.url)))
if (existsSync('.env')) process.loadEnvFile('.env')
const env = process.env
env.NODE_ENV = 'production'
const bootstrap = env.TRIGLOOP_BOOTSTRAP === 'true'
if (bootstrap && (!env.SESSION_SECRET || !env.TRIGLOOP_ENCRYPTION_KEY)) {
  const folder = env.DATA_DIR ?? '.data'
  mkdirSync(folder, { recursive: true })
  const path = join(folder, 'runtime.env')
  if (!existsSync(path))
    writeFileSync(
      path,
      'TRIGLOOP_ENCRYPTION_KEY=' +
        randomBytes(32).toString('base64') +
        '\nSESSION_SECRET=' +
        randomBytes(32).toString('hex') +
        '\n',
      { mode: 0o600, flag: 'wx' },
    )
  process.loadEnvFile(path)
}
const command = (app, file = 'index') => [
  '--import',
  'tsx',
  'apps/' + app + '/dist/' + file + '.js',
]
if (bootstrap) {
  const result = spawnSync(process.execPath, command('api', 'seed'), { stdio: 'inherit' })
  if (result.status !== 0) process.exit(result.status ?? 1)
}
const children = new Set()
let stopping = false
function shutdown(code = 0) {
  if (stopping) return
  stopping = true
  process.exitCode = code
  for (const child of children) child.kill('SIGTERM')
}
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => shutdown())
for (const app of ['api', 'worker', ...(env.TRIGLOOP_MOCK === 'true' ? ['mock-service'] : [])]) {
  const child = spawn(process.execPath, command(app), { stdio: 'inherit', windowsHide: true })
  children.add(child)
  child.on('exit', (code) => {
    children.delete(child)
    if (!stopping) shutdown(code || 1)
  })
  child.on('error', () => shutdown(1))
}
