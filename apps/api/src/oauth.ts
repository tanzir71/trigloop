import * as oauth from 'oauth4webapi'
import { z } from 'zod'
import { eq, and, gt } from 'drizzle-orm'
import { oauthStates, connections } from '@trigloop/db'
import { provider, tokenValues, tokenMeta, request } from '@trigloop/engine'
import { getPath } from '@trigloop/templating'
import { type Context, need, invalid, name, meta, workspace } from './context'

export function oauthRoutes(ctx: Context) {
  const { store, app, registry } = ctx,
    { db, config } = store
  const redirectUri = config.PUBLIC_BASE_URL + '/oauth/callback'
  app.get(
    '/api/oauth/:integrationId/start',
    {
      schema: {
        ...meta('startOAuth', 'Start a browser authorization or reconnect a provider', 'session'),
        params: z.object({ integrationId: name }),
        querystring: z.object({
          label: name.optional(),
          connectionId: name.optional(),
          returnTo: z.string().optional(),
        }),
      },
    },
    async (req, res) => {
      const m = need(registry.get(req.params.integrationId))
      const ws = workspace(req),
        { label, connectionId, returnTo } = req.query
      if (m.auth.type !== 'oauth2') return invalid('OAuth is not available')
      const spec = m.auth.oauth2
      if (connectionId && need(store.connection(ws, connectionId)).integrationId !== m.id)
        invalid('Incompatible connection')
      const state = oauth.generateRandomState(),
        codeVerifier = oauth.generateRandomCodeVerifier()
      const url = new URL(spec.authorizeUrl)
      const { client } = (() => {
        try {
          return provider(spec)
        } catch {
          return invalid('OAuth provider is not configured')
        }
      })()
      const params = {
        ...spec.extraAuthorizeParams,
        client_id: client.client_id,
        response_type: 'code',
        scope: spec.scopes.join(spec.scopeSeparator ?? ' '),
        redirect_uri: redirectUri,
        state,
      }
      for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value)
      if (spec.pkce !== false) {
        url.searchParams.set('code_challenge', await oauth.calculatePKCECodeChallenge(codeVerifier))
        url.searchParams.set('code_challenge_method', 'S256')
      }
      const redirectTo =
        returnTo && /^\/(approve|workflows)\/[A-Za-z0-9_-]+$/.test(returnTo)
          ? returnTo
          : '/connections'
      db.insert(oauthStates)
        .values({
          workspaceId: ws,
          state,
          codeVerifier,
          redirectTo,
          connectionId,
          label: label ?? m.name,
          integrationId: m.id,
          expiresAt: Date.now() + 600000,
        })
        .run()
      return res.redirect(url.href)
    },
  )
  app.get(
    '/oauth/callback',
    {
      schema: {
        ...meta(
          'finishOAuth',
          'Exchange a one-time provider authorization and store credentials',
          'session',
        ),
        querystring: z.object({ state: name }).passthrough(),
      },
    },
    async (req, res) => {
      const ws = workspace(req)
      const pending = db
        .delete(oauthStates)
        .where(
          and(
            eq(oauthStates.workspaceId, ws),
            eq(oauthStates.state, req.query.state),
            gt(oauthStates.expiresAt, Date.now()),
          ),
        )
        .returning()
        .get()
      if (!pending) return invalid('Authorization expired or already used')
      const m = need(registry.get(pending.integrationId))
      if (m.auth.type !== 'oauth2') return invalid('OAuth is not available')
      const spec = m.auth.oauth2
      const old = pending.connectionId
        ? need(store.connection(ws, pending.connectionId))
        : undefined
      if (old && old.integrationId !== m.id) invalid('Incompatible connection')
      try {
        const { server, client, auth, options } = provider(spec)
        const params = oauth.validateAuthResponse(
          server,
          client,
          new URL(req.url, config.PUBLIC_BASE_URL),
          pending.state,
        )
        const response = await oauth.authorizationCodeGrantRequest(
          server,
          client,
          auth,
          params,
          redirectUri,
          spec.pkce === false ? oauth.nopkce : pending.codeVerifier,
          options,
        )
        const tokens = await oauth.processAuthorizationCodeResponse(server, client, response)
        const secrets = tokenValues(tokens)
        let account: string | undefined
        if (spec.accountInfo) {
          const { output } = await request({
            manifest: m,
            operation: spec.accountInfo.operation,
            inputs: {},
            connection: secrets,
          })
          const label = getPath(output, spec.accountInfo.labelPath)
          if (typeof label === 'string') account = label.slice(0, 160)
        }
        const values = {
          ...store.encrypt(secrets),
          meta: { ...tokenMeta(secrets), account },
          label: account || pending.label,
          status: 'ok' as const,
        }
        const row = old
          ? db
              .update(connections)
              .set(values)
              .where(and(eq(connections.id, old.id), eq(connections.workspaceId, ws)))
              .returning()
              .get()
          : db
              .insert(connections)
              .values({ ...values, workspaceId: ws, authType: 'oauth2', integrationId: m.id })
              .returning()
              .get()
        return res.redirect(pending.redirectTo + '?connected=' + encodeURIComponent(row.id))
      } catch {
        return invalid('Authorization failed. Start again from Connections.')
      }
    },
  )
}
