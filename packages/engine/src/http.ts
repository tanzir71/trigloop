import { fetch, Headers } from 'undici'
import {
  compare,
  type HttpOperation,
  type IntegrationManifest,
  type Values,
} from '@trigloop/schema'
import { resolveTemplates, getPath } from '@trigloop/templating'
import { redact } from '@trigloop/db'

export type HttpArgs = {
  manifest: IntegrationManifest
  operation: HttpOperation
  connection?: Values
  inputs: Values
  scope?: Values
  signal?: AbortSignal
  idempotencyKey?: string
  skipAuth?: boolean
}
export type Exchange = { status: number; headers: Record<string, string>; body: unknown }
export class HttpFailure extends Error {
  constructor(
    message: string,
    readonly status = 0,
    readonly raw?: Exchange,
    readonly retryAfterMs = 0,
  ) {
    super(message)
  }
}
function strings(values: unknown): Record<string, string> {
  return Object.fromEntries(
    Object.entries((values ?? {}) as Values)
      .filter(([, v]) => v !== undefined && v !== '')
      .map(([k, v]) => [k, String(v)]),
  )
}
export async function request(args: HttpArgs, warnings: string[] = []) {
  const { manifest: m, operation: op, connection = {}, inputs, scope = {} } = args
  const resolve = (v: unknown, omit = false) =>
    resolveTemplates(v, { ...scope, inputs, connection, env: {} }, warnings, omit)
  const auth = args.skipAuth ? { type: 'none' as const } : m.auth
  const apply = 'apply' in auth ? auth.apply : undefined
  const base = m.baseUrl ? String(resolve(m.baseUrl)) : undefined
  const url = new URL(String(resolve(op.url)), base)
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password)
    throw new HttpFailure('Invalid HTTP URL', 400)
  if (base && auth.type !== 'none' && op.url.startsWith('/') && url.origin !== new URL(base).origin)
    throw new HttpFailure('Invalid origin', 400)
  const headers = new Headers({
    ...strings(resolve(op.headers)),
    ...strings(resolve(apply?.headers)),
  })
  for (const [k, v] of Object.entries({
    ...strings(resolve(op.query)),
    ...strings(resolve(apply?.query)),
  }))
    url.searchParams.set(k, v)
  if (apply?.basic)
    headers.set(
      'authorization',
      'Basic ' +
        Buffer.from(
          String(resolve(apply.basic.username)) + ':' + String(resolve(apply.basic.password)),
        ).toString('base64'),
    )
  if (auth.type === 'oauth2') {
    if (auth.oauth2.tokenPlacement === 'query')
      url.searchParams.set('access_token', String(connection.access_token))
    else headers.set('authorization', 'Bearer ' + connection.access_token)
  }
  if (op.idempotencyKeyHeader && args.idempotencyKey)
    headers.set(op.idempotencyKeyHeader, args.idempotencyKey)
  let body: string | undefined
  if (op.body)
    switch (op.body.type) {
      case 'fromInput':
      case 'json':
        body = JSON.stringify(
          op.body.type === 'json' ? resolve(op.body.value, true) : inputs[op.body.key],
        )
        headers.set('content-type', 'application/json')
        break
      case 'form':
        body = new URLSearchParams(strings(resolve(op.body.value))).toString()
        headers.set('content-type', 'application/x-www-form-urlencoded')
        break
      case 'raw':
        body = String(resolve(op.body.value))
        headers.set('content-type', op.body.contentType)
        break
      case 'multipart':
        throw new HttpFailure('File access unavailable', 400)
    }
  const signal = AbortSignal.timeout(op.timeoutMs ?? 30000)
  let exchange: Exchange
  try {
    const response = await fetch(url, {
      method: op.method,
      headers,
      body,
      redirect: 'manual',
      signal: args.signal ? AbortSignal.any([args.signal, signal]) : signal,
    })
    const text = await response.text()
    let data: unknown = text
    try {
      data = JSON.parse(text)
    } catch {
      /* Plain-text response */
    }
    exchange = {
      status: response.status,
      headers: Object.fromEntries(response.headers.entries()),
      body: data,
    }
  } catch {
    throw new HttpFailure('HTTP request failed')
  }
  const { status } = exchange
  const secrets = [
    connection,
    headers.get('authorization'),
    headers.get('x-api-key'),
    headers.get('cookie'),
  ]
  const raw = redact(exchange, secrets)
  if (!(op.successStatus?.includes(status) ?? (status >= 200 && status < 300))) {
    const retry = exchange.headers['retry-after']
    const wait = Number.isFinite(Number(retry))
      ? Number(retry) * 1000
      : Math.max(0, (Date.parse(retry) || 0) - Date.now())
    throw new HttpFailure('HTTP ' + status, status, raw, wait)
  }
  for (const check of op.expect ?? []) {
    const val = getPath(
      /^(body|headers|status)(\.|$)/.test(check.path) ? exchange : exchange.body,
      check.path,
    )
    if (!compare(val, check.op, check.value))
      throw new HttpFailure(redact(check.message ?? 'Response check failed', secrets), status, raw)
  }
  const output = op.output?.map
    ? resolveTemplates(op.output.map, { response: exchange }, warnings)
    : getPath(exchange, op.output?.path ?? 'body')
  return { output: redact(output, secrets), raw, warnings }
}
