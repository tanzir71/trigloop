import { it, expect, afterEach } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { Store, loadConfig, randomSecret, redact, capped } from './index'
const dir = mkdtempSync(join(tmpdir(), 'trigloop-queue-'))
const config = loadConfig({
  DATABASE_URL: join(dir, 'test.db'),
  TRIGLOOP_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
  SESSION_SECRET: randomSecret(),
})
let now = 10000
const stores = [new Store(config, () => now), new Store(config, () => now)]
afterEach(() => {
  for (const s of stores) s.sqlite.exec('DELETE FROM jobs')
})
import { afterAll } from 'vitest'
afterAll(() => {
  stores.forEach((s) => s.close())
  rmSync(dir, { recursive: true, force: true })
})
it('leases 50 jobs once across two database connections', async () => {
  const seen: string[] = []
  for (let i = 0; i < 50; i++) stores[0].queue.enqueue('task', { i })
  await Promise.all(
    stores.map(async ({ queue }, i) => {
      for (;;) {
        const job = queue.lease(String(i), ['task'])
        if (!job) return
        await new Promise((resolve) => setImmediate(resolve))
        seen.push(job.id)
        expect(queue.complete(job.id, String(i))).toBe(true)
      }
    }),
  )
  expect(seen.length).toBe(50)
  expect(new Set(seen).size).toBe(50)
})
it('guards ownership across expiry, redrive, heartbeat and deduplication', () => {
  const [a, b] = stores.map((s) => s.queue)
  const opts = { dedupeKey: 'X', maxAttempts: 2 }
  const job = a.enqueue('task', {}, opts)
  expect(b.enqueue('task', {}, opts).id).toBe(job.id)
  expect(a.lease('a', ['task'], 10)?.id).toBe(job.id)
  expect(a.heartbeat(job.id, 'a', 20)).toBe(true)
  now += 21
  expect(b.reap()).toBe(1)
  expect(b.lease('b', ['task'])?.id).toBe(job.id)
  expect(a.complete(job.id, 'a')).toBe(false)
  expect(a.fail(job.id, 'a', Error())).toBe(false)
  expect(b.fail(job.id, 'b', Error())).toBe(true)
  expect(b.redrive(job.id)).toBe(true)
  expect(a.lease('a', ['task'])?.attempts).toBe(1)
})
it('masks strings and headers and caps large records', () => {
  expect(redact({ Authorization: 's', nested: ['a secret'] }, ['secret'])).toEqual({
    Authorization: '[redacted]',
    nested: ['a [redacted]'],
  })
  expect(Buffer.byteLength(JSON.stringify(capped('x'.repeat(300000))))).toBeLessThan(262144)
})
