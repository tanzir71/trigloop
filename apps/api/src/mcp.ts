import { TrigloopClient, ApiFailure } from '@trigloop/client'
import { serveMessage, tools } from '@trigloop/mcp'
import { meta, type Context } from './context'
export function mcpRoutes({ app, store }: Context) {
  const base = store.config.PUBLIC_BASE_URL
  app.get(
    '/llms.txt',
    { schema: meta('agentGuide', 'Read automation and installation notes', 'public') },
    (_req, res) =>
      res
        .type('text/plain')
        .send(
          [
            '# Trigloop',
            'Self-hosted workflow automation using JSON integrations. Clone https://github.com/tanzir71/trigloop and run docker compose up --build.',
            'Create a scoped API token in Settings. For Claude Code, Codex or Cursor, configure a stdio server using pnpm --silent mcp --url ' +
              base +
              ' with TRIGLOOP_TOKEN in the environment. Use HTTP at ' +
              base +
              '/mcp with a bearer token.',
            'Use request_connection for credentials. Give approval URLs to the human. Never ask for passwords or tokens in chat.',
            'OpenAPI ' + base + '/api/openapi.json',
            'Manifest contract ' + base + '/api/docs/manifest-spec',
            'Tool guide https://tanzir71.github.io/trigloop/agents/',
            ...tools.map((t) => '- ' + t.name + ' — ' + t.description),
          ].join('\n'),
        ),
  )
  app.post(
    '/mcp',
    { schema: meta('sendMcpMessage', 'Use the stateless MCP Streamable HTTP transport', 'token') },
    async (req, res) => {
      const authorization = req.headers.authorization!
      const client = new TrigloopClient(base, '', async (path, method, body) => {
        const response = await app.inject({
          method: method as 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'PUT',
          url: path,
          headers: { authorization },
          payload: body as Record<string, unknown> | undefined,
        })
        const value = response.json()
        if (response.statusCode >= 400)
          throw new ApiFailure(response.statusCode, value?.error?.message ?? 'Request failed')
        return value
      })
      const headers = new Headers()
      for (const k of ['accept', 'content-type', 'mcp-protocol-version', 'mcp-session-id'])
        if (req.headers[k]) headers.set(k, String(req.headers[k]))
      const response = await serveMessage(
        client,
        new Request(base + '/mcp', { method: 'POST', headers, body: JSON.stringify(req.body) }),
        req.body,
      )
      return res
        .code(response.status)
        .type(response.headers.get('content-type') ?? 'application/json')
        .send(response.body || undefined)
    },
  )
}
