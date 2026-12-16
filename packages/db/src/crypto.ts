import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import type { Values } from '@trigloop/schema'
export const randomSecret = () => randomBytes(32).toString('base64url')
export const hash = (s: string) => createHash('sha256').update(s).digest('hex')
export function encryptionKey(encoded = process.env.TRIGLOOP_ENCRYPTION_KEY) {
  const key = Buffer.from(encoded ?? '', 'base64')
  if (key.length !== 32 || key.toString('base64') !== encoded)
    throw Error('TRIGLOOP_ENCRYPTION_KEY must encode 32 bytes in base64')
  return key
}
export function encryptJson(value: Values, key = encryptionKey()) {
  const iv = randomBytes(12),
    cipher = createCipheriv('aes-256-gcm', key, iv)
  const enc = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()])
  return { iv, enc, tag: cipher.getAuthTag() }
}
export function decryptJson(
  data: { enc: Buffer; iv: Buffer; tag: Buffer },
  key = encryptionKey(),
): Values {
  const cipher = createDecipheriv('aes-256-gcm', key, data.iv)
  cipher.setAuthTag(data.tag)
  return JSON.parse(Buffer.concat([cipher.update(data.enc), cipher.final()]).toString())
}
const sensitive =
  /^(authorization|cookie|set-cookie|x-api-key|proxy-authorization|password|client_secret|access_token|refresh_token)$/i
export function redact<T>(value: T, secrets: unknown = []): T {
  const hidden = new Set<string>()
  function collect(v: unknown) {
    if (typeof v === 'string' && v) {
      hidden.add(v)
      hidden.add(encodeURIComponent(v))
      hidden.add(JSON.stringify(v).slice(1, -1))
    } else if (v && typeof v === 'object') Object.values(v).forEach(collect)
  }
  collect(secrets)
  const strings = [...hidden].sort((a, b) => b.length - a.length)
  const mask = (s: string) =>
    strings.reduce(
      (r, k) => (k.length >= 4 ? r.replaceAll(k, '[redacted]') : r === k ? '[redacted]' : r),
      s,
    )
  function scrub(v: unknown): unknown {
    if (typeof v === 'string') return mask(v)
    if (Array.isArray(v)) return v.map(scrub)
    if (v && typeof v === 'object')
      return Object.fromEntries(
        Object.entries(v).map(([k, x]) => [
          mask(k),
          sensitive.test(k) || (k === 'value' && sensitive.test(String((v as Values).key)))
            ? '[redacted]'
            : scrub(x),
        ]),
      )
    return v
  }
  return scrub(value) as T
}
export function capped<T>(value: T): T | { __truncated: true; preview: string } {
  const raw = JSON.stringify(value) ?? 'null'
  if (Buffer.byteLength(raw) <= 262144) return value
  return { __truncated: true, preview: Buffer.from(raw).subarray(0, 120000).toString('utf8') }
}
