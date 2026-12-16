import { parseEnv } from 'node:util'
import { z } from 'zod'
import { resolve, dirname } from 'node:path'
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { randomBytes } from 'node:crypto'
import { encryptionKey, randomSecret } from './crypto'

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const path = z
  .string()
  .min(1)
  .transform((v) => (v === ':memory:' ? v : resolve(root, v)))
export const ConfigSchema = z.object({
  DATABASE_URL: path.default('.data/trigloop.sqlite'),
  DATA_DIR: path.default('.data'),
  INTEGRATIONS_DIR: path.default('integrations'),
  TRIGLOOP_ENCRYPTION_KEY: z.string().transform((s) => encryptionKey(s)),
  PUBLIC_BASE_URL: z
    .string()
    .url()
    .default('http://localhost:4000')
    .transform((s) => s.replace(/\/$/, '')),
  SESSION_SECRET: z.string().min(32),
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).default(4),
  RUN_RETENTION_DAYS: z.coerce.number().int().positive().default(30),
  PORT: z.coerce.number().int().default(4000),
  NODE_ENV: z.enum(['production', 'development', 'test']).default('development'),
  TRIGLOOP_ALLOW_AGENT_INTEGRATIONS: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
})
export type Config = z.infer<typeof ConfigSchema>
export function loadConfig(env: NodeJS.ProcessEnv = process.env) {
  const file = resolve(root, '.env')
  if (env === process.env && existsSync(file)) process.loadEnvFile(file)
  if (
    env === process.env &&
    env.NODE_ENV !== 'production' &&
    (!env.TRIGLOOP_ENCRYPTION_KEY || !env.SESSION_SECRET)
  ) {
    const folder = resolve(root, '.data'),
      dev = resolve(folder, 'dev.env')
    mkdirSync(folder, { recursive: true })
    if (!existsSync(dev)) {
      try {
        writeFileSync(
          dev,
          'TRIGLOOP_ENCRYPTION_KEY=' +
            randomBytes(32).toString('base64') +
            '\nSESSION_SECRET=' +
            randomSecret() +
            '\n',
          { mode: 0o600, flag: 'wx' },
        )
      } catch (err) {
        if (!existsSync(dev)) throw err
      }
    }
    const generated = parseEnv(readFileSync(dev, 'utf8'))
    env.TRIGLOOP_ENCRYPTION_KEY ||= generated.TRIGLOOP_ENCRYPTION_KEY
    env.SESSION_SECRET ||= generated.SESSION_SECRET
  }
  return ConfigSchema.parse(env)
}
