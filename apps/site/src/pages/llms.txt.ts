import { absolute, repo } from '../site.mjs'
import { integrations, tools } from '../catalog'
export function GET() {
  return new Response(
    `# Trigloop

Self-hosted, MIT-licensed workflow automation. Each integration is a JSON manifest.

Install from source with Docker Compose:
git clone ${repo}.git
cd trigloop
docker compose up --build -d

The local demo binds to http://localhost:4000. Have the user sign in and create a scoped token in Settings → API tokens. Use TRIGLOOP_TOKEN from the client's environment. Do not ask for it in chat or include it in source files.
Streamable HTTP: http://localhost:4000/mcp with an Authorization bearer header.
Stdio from the checkout after pnpm install --frozen-lockfile: pnpm --silent mcp --url http://localhost:4000
Client setup: ${absolute('docs/agent-quickstart/')}
Self-hosting: ${absolute('docs/self-hosting/')}
Manifest reference: ${absolute('docs/manifest-spec/')}
Tool reference: ${absolute('agents/')}
OpenAPI on the running instance: http://localhost:4000/api/openapi.json

Never request a user's credentials. Return a human approval link for connections and enabling workflows.

## Integrations
${integrations.map((m) => '- ' + m.name + ' ' + absolute('integrations/' + m.id + '/')).join('\n')}

## MCP tools
${tools.map((t) => '- ' + t.name + ' — ' + t.description).join('\n')}

Additional action tools are generated from installed manifests and available accounts. Use list_integrations and list_connections before testing. Step tests can have side effects.`,
    { headers: { 'content-type': 'text/plain; charset=utf-8' } },
  )
}
