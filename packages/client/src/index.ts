import createClient from 'openapi-fetch'
import type { paths, operations } from './openapi'
import { endpoints } from './endpoints'
export { endpoints }
export type { paths, operations }
export type Operation = keyof operations
type Fields<T> = T extends object ? T : unknown
type Param<T> = [T] extends [never | undefined] ? unknown : Fields<NonNullable<T>>
type Body<T> = T extends { requestBody: { content: { 'application/json': infer B } } } ? B : unknown
export type Input<K extends Operation> = Param<operations[K]['parameters']['path']> &
  Param<operations[K]['parameters']['query']> &
  Body<operations[K]>
export type Args = Record<string, unknown>
export class ApiFailure extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}
type Sender = (path: string, method: string, body?: unknown) => Promise<unknown>
export class TrigloopClient {
  readonly http
  private readonly send: Sender
  constructor(url: string, token: string, send?: Sender) {
    const baseUrl = url.replace(/\/+$/, '')
    const headers = { Authorization: 'Bearer ' + token }
    this.http = createClient<paths>({ baseUrl, headers })
    this.send =
      send ??
      (async (path, method, body) => {
        const response = await fetch(baseUrl + path, {
          method,
          headers: {
            ...headers,
            ...(body === undefined ? {} : { 'content-type': 'application/json' }),
          },
          redirect: 'error',
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(130000),
        })
        const data = await response.json().catch(() => null)
        if (!response.ok)
          throw new ApiFailure(response.status, data?.error?.message ?? 'Request failed')
        return data
      })
  }
  call<K extends Operation>(
    key: K,
    ...args: unknown extends Input<K> ? [input?: Args] : [input: Input<K>]
  ) {
    return this.invoke(key, (args[0] ?? {}) as Args)
  }
  invoke(key: Operation, input: Args = {}) {
    const op = endpoints[key]
    const values = { ...input }
    const path = op.path.replace(/\{([^}]+)\}/g, (_, k: string) => {
      const value = values[k]
      delete values[k]
      if (typeof value !== 'string' || !value || value === '.' || value === '..')
        throw new ApiFailure(400, 'Missing or invalid ' + k)
      return encodeURIComponent(value)
    })
    const query = new URLSearchParams()
    for (const k of op.query)
      if (values[k] != null) {
        query.set(k, String(values[k]))
        delete values[k]
      }
    return this.send(
      path + (query.size ? '?' + query : ''),
      op.method,
      op.body ? values : undefined,
    )
  }
}
