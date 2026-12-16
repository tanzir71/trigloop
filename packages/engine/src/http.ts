import { freshConnection } from './oauth'
import { acquire, multipart, readBody, type Access } from './transport'
import { fetch, Headers, type FormData } from 'undici'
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
  access?: Access
  literal?: boolean
  singlePage?: boolean
  cursor?: string
  additionalSecrets?: unknown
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
async function exchangePage(args: HttpArgs, warnings: string[], cursor?: string, origin?: string) {
  const { manifest: m, operation: op, connection = {}, inputs, scope = {} } = args
  const resolve = (v: unknown, omit = false) =>
    args.literal
      ? v
      : resolveTemplates(v, { ...scope, inputs, connection, env: {} }, warnings, omit)
  const auth = args.skipAuth ? { type: 'none' as const } : m.auth
  const apply = 'apply' in auth ? auth.apply : undefined
  const base = m.baseUrl ? String(resolve(m.baseUrl)) : undefined
  const page = op.paginate
  const url = new URL(
    page?.type === 'linkHeader' && cursor ? cursor : String(resolve(op.url)),
    base,
  )
  if (
    page?.type === 'linkHeader' &&
    cursor &&
    url.origin !== new URL(String(resolve(op.url)), base).origin
  )
    throw new HttpFailure('Pagination changed origin', 400)
  if (origin && origin !== url.origin) throw new HttpFailure('Pagination changed origin', 400)
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password)
    throw new HttpFailure('Invalid HTTP URL', 400)
  if (base && auth.type !== 'none' && op.url.startsWith('/') && url.origin !== new URL(base).origin)
    throw new HttpFailure('Invalid origin', 400)
  const headers = new Headers({
    ...strings(resolve(op.headers)),
    ...strings(resolve(apply?.headers)),
  })
  for (const [k, v] of Object.entries({
    ...strings(page?.type === 'linkHeader' && cursor ? {} : resolve(op.query)),
    ...strings(resolve(apply?.query)),
  }))
    url.searchParams.set(k, v)
  if (page && (page.type === 'page' || page.type === 'offset')) {
    url.searchParams.set(
      page.param,
      cursor ?? String(page.type === 'offset' ? 0 : (page.start ?? 1)),
    )
    if (page.limitParam && page.limit) url.searchParams.set(page.limitParam, String(page.limit))
  }
  if (page?.type === 'cursor' && cursor && page.in !== 'body')
    url.searchParams.set(page.param, cursor)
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
  let body: string | FormData | undefined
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
        body = await multipart(op.body.parts, resolve, args.access)
        headers.delete('content-type')
    }
  if (page?.type === 'cursor' && page.in === 'body' && cursor) {
    if (op.body?.type === 'form') {
      const form = new URLSearchParams(String(body))
      form.set(page.param, cursor)
      body = form.toString()
    } else {
      body = JSON.stringify({ ...JSON.parse(String(body ?? '{}')), [page.param]: cursor })
      headers.set('content-type', 'application/json')
    }
  }
  const release = await acquire(m, args.access, args.signal)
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
    const data = await readBody(response, args.access)
    exchange = {
      status: response.status,
      headers: Object.fromEntries(response.headers.entries()),
      body: data,
    }
  } catch {
    throw new HttpFailure('HTTP request failed')
  } finally {
    release()
  }
  const { status } = exchange
  const secrets = [
    connection,
    args.additionalSecrets,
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
  return { exchange, raw, secrets, url }
}

async function login(args: HttpArgs) {
  const {
    manifest: { auth },
    access,
  } = args
  if (auth.type !== 'session') return
  const { operation, tokenPath, expiresInPath } = auth.session
  const { exchange } = await exchangePage(
    { ...args, operation, skipAuth: true, idempotencyKey: undefined },
    [],
  )
  const token = getPath(exchange.body, tokenPath)
  if (typeof token !== 'string' || !token) throw new HttpFailure('Session token missing', 401)
  const ttl = expiresInPath ? Number(getPath(exchange.body, expiresInPath)) : 0
  args.connection = {
    ...args.connection,
    session: { token, expiresAt: ttl ? Date.now() + ttl * 1000 : undefined },
  }
  if (access?.connectionId)
    access.store.saveSecrets(access.workspaceId, access.connectionId, args.connection)
}

export async function request(options: HttpArgs, warnings: string[] = []) {
  const args = { ...options }
  const {
    manifest: { auth },
    operation: op,
  } = args
  const page = op.paginate,
    all: unknown[] = [],
    seen = new Set<string>()
  let cursor = args.cursor,
    origin: string | undefined,
    refreshed = false
  if (auth.type === 'oauth2' && !args.skipAuth && args.connection) {
    try {
      args.connection = await freshConnection(auth.oauth2, args.connection, args.access)
    } catch {
      throw new HttpFailure('OAuth authorization expired. Reconnect the account.', 401)
    }
  }
  const session = args.connection?.session as Values | undefined
  if (
    auth.type === 'session' &&
    !args.skipAuth &&
    (!session?.token || Number(session.expiresAt) <= Date.now())
  )
    await login(args)
  for (let i = 0; ; i++) {
    const load = () => exchangePage(args, warnings, cursor, origin)
    const { exchange, raw, secrets, url } = await load().catch(async (e) => {
      if (
        e instanceof HttpFailure &&
        e.status === 401 &&
        auth.type === 'session' &&
        !refreshed &&
        !args.skipAuth
      ) {
        refreshed = true
        await login(args)
        return load()
      }
      throw e
    })
    origin = url.origin
    const data = getPath(exchange, op.output?.path ?? 'body')
    const map = (v: unknown) =>
      op.output?.map
        ? resolveTemplates(op.output.map, { response: { ...exchange, body: v } }, warnings)
        : v
    if (!page) return { output: redact(map(data), secrets), raw, warnings, nextCursor: undefined }
    const items = page.itemsPath ? getPath(data, page.itemsPath) : data
    if (!Array.isArray(items)) throw new HttpFailure('Expected an array for pagination', 422, raw)
    all.push(...redact(items.map(map), secrets))
    let next: unknown
    if (page.type === 'cursor')
      next = getPath(exchange, page.cursorPath) ?? getPath(exchange.body, page.cursorPath)
    else if (page.type === 'linkHeader') {
      const link = exchange.headers.link?.match(/<([^>]+)>\s*;\s*rel="?next"?/i)?.[1]
      if (link) {
        const target = new URL(link, url)
        if (target.origin !== origin) throw new HttpFailure('Invalid pagination link', 422)
        next = target.href
      }
    } else if (items.length && (!page.limit || items.length >= page.limit)) {
      next = Number(url.searchParams.get(page.param)) + (page.type === 'page' ? 1 : page.limit)
    }
    const nextCursor = next == null || next === '' ? undefined : String(next)
    if (args.singlePage || !nextCursor || seen.has(nextCursor) || i + 1 >= (page.maxPages ?? 10))
      return { output: all, raw, warnings, nextCursor: redact(nextCursor, secrets) }
    seen.add(nextCursor)
    cursor = nextCursor
  }
}
