import * as oauth from 'oauth4webapi'
import { eq, and } from 'drizzle-orm'
import { connections } from '@trigloop/db'
import type { OAuth2Spec, Values } from '@trigloop/schema'
import type { Access } from './transport'

export function provider(spec: OAuth2Spec, refresh = false) {
  const client_id = process.env[spec.clientIdEnv],
    secret = process.env[spec.clientSecretEnv]
  if (!client_id || !secret) throw Error('Provider is not configured')
  const token_endpoint = refresh && spec.refreshUrl ? spec.refreshUrl : spec.tokenUrl
  for (const endpoint of [token_endpoint, spec.authorizeUrl]) {
    const url = new URL(endpoint)
    if (
      url.protocol !== 'https:' &&
      !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
    )
      throw Error('OAuth requires HTTPS')
  }
  const server: oauth.AuthorizationServer = {
    issuer: new URL(spec.authorizeUrl).origin,
    authorization_endpoint: spec.authorizeUrl,
    token_endpoint,
  }
  const client: oauth.Client = { client_id }
  const auth =
    spec.tokenRequestAuth === 'basic'
      ? oauth.ClientSecretBasic(secret)
      : oauth.ClientSecretPost(secret)
  const options = {
    additionalParameters: spec.tokenParams,
    signal: AbortSignal.timeout(20000),
    [oauth.allowInsecureRequests]: token_endpoint.startsWith('http:'),
  }
  return { server, client, auth, options }
}
export function tokenValues(tokens: oauth.TokenEndpointResponse, old: Values = {}) {
  const expires_at =
    tokens.expires_in === undefined ? undefined : Date.now() + Number(tokens.expires_in) * 1000
  return {
    ...old,
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token ?? old.refresh_token,
    expires_at,
    scope: tokens.scope ?? old.scope,
  }
}
export function tokenMeta(data: Values) {
  return {
    expires_at: data.expires_at,
    scopes: String(data.scope ?? '')
      .split(' ')
      .filter(Boolean),
  }
}
const refreshing = new Map<string, Promise<Values>>()
export async function freshConnection(spec: OAuth2Spec, connection: Values, access?: Access) {
  if (!connection.expires_at || Number(connection.expires_at) > Date.now() + 60000)
    return connection
  if (!connection.refresh_token || spec.refresh === false) {
    if (Number(connection.expires_at) > Date.now()) return connection
    throw Error('Reconnect required')
  }
  const key = access?.connectionId
  if (key && refreshing.has(key)) return refreshing.get(key)!
  async function refresh() {
    const { server, client, auth, options } = provider(spec, true)
    const response = await oauth.refreshTokenGrantRequest(
      server,
      client,
      auth,
      String(connection.refresh_token),
      options,
    )
    const data = tokenValues(
      await oauth.processRefreshTokenResponse(server, client, response),
      connection,
    )
    if (access && key) {
      const { store, workspaceId } = access
      const row = store.connection(workspaceId, key)
      if (!row) throw Error('Connection missing')
      store.db
        .update(connections)
        .set({ ...store.encrypt(data), meta: { ...row.meta, ...tokenMeta(data) }, status: 'ok' })
        .where(and(eq(connections.workspaceId, workspaceId), eq(connections.id, key)))
        .run()
    }
    return data
  }
  const pending = refresh()
  if (key) refreshing.set(key, pending)
  try {
    return await pending
  } finally {
    if (key) refreshing.delete(key)
  }
}
