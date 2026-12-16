import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { FormData, type Response } from 'undici'
import { files, id, type Store } from '@trigloop/db'
import type { IntegrationManifest, Values } from '@trigloop/schema'

export type Access = { store: Store; workspaceId: string; connectionId?: string }
const buckets = new Map<string, { tokens: number; updated: number; active: number }>()
export async function acquire(
  manifest: IntegrationManifest,
  access?: Access,
  signal?: AbortSignal,
) {
  const rate = manifest.rateLimit
  const key = access?.connectionId
  if (!rate || !key) return () => {}
  const capacity = rate.requestsPerMinute ?? Infinity
  const bucket = buckets.get(key) ?? { tokens: capacity, updated: Date.now(), active: 0 }
  buckets.set(key, bucket)
  for (;;) {
    const now = Date.now()
    bucket.tokens = Number.isFinite(capacity)
      ? Math.min(capacity, bucket.tokens + ((now - bucket.updated) * capacity) / 60000)
      : capacity
    bucket.updated = now
    if (bucket.active < (rate.concurrency ?? Infinity) && bucket.tokens >= 1) {
      bucket.tokens--
      bucket.active++
      return () => {
        bucket.active--
      }
    }
    await wait(
      bucket.tokens < 1 ? Math.ceil(((1 - bucket.tokens) * 60000) / capacity) : 30,
      undefined,
      { signal },
    )
  }
}
export async function multipart(
  parts: Record<string, string | { file: string }>,
  resolve: (v: unknown) => unknown,
  access?: Access,
) {
  const body = new FormData()
  for (const [key, value] of Object.entries(parts)) {
    if (typeof value === 'string') {
      body.append(key, String(resolve(value)))
      continue
    }
    const ref = resolve(value.file) as Values
    const row = access?.store.file(access.workspaceId, String(ref?.fileId))
    if (!row) throw Error('File unavailable')
    body.append(
      key,
      new Blob([new Uint8Array(await readFile(row.path))], { type: row.mimeType }),
      row.name,
    )
  }
  return body
}
export async function readBody(res: Response, access?: Access): Promise<unknown> {
  const disposition = res.headers.get('content-disposition') ?? ''
  const mimeType = res.headers.get('content-type')?.split(';')[0] ?? 'application/octet-stream'
  const binary =
    !!access &&
    res.ok &&
    (/attachment/i.test(disposition) ||
      /^(image|audio|video)\/|^application\/(octet-stream|pdf|zip)/.test(mimeType))
  const chunks: Buffer[] = []
  let size = 0
  if (res.body)
    for await (const chunk of res.body) {
      size += chunk.byteLength
      if (size > 10 * 1024 * 1024) throw Error('Response too large')
      chunks.push(Buffer.from(chunk))
    }
  const data = Buffer.concat(chunks)
  if (binary && access) {
    const fileId = id(),
      dir = join(access.store.config.DATA_DIR, 'files'),
      path = join(dir, fileId)
    const name = disposition.match(/filename="?([^";]+)/i)?.[1] ?? 'download'
    await mkdir(dir, { recursive: true })
    await writeFile(path, data, { flag: 'wx', mode: 0o600 })
    access.store.db
      .insert(files)
      .values({
        id: fileId,
        workspaceId: access.workspaceId,
        name,
        path,
        mimeType,
        size,
        expiresAt: Date.now() + 7 * 86400000,
      })
      .run()
    return { fileId, name, mimeType, size }
  }
  const text = data.toString()
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}
