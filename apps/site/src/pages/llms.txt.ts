import { absolute, repo } from '../site.mjs'
import { integrations, agentSpec } from '../catalog'
export function GET() {
  return new Response(
    `# Trigloop

Self-hosted, MIT-licensed workflow automation. Each integration is a JSON manifest.

Check the current release status at ${repo}/blob/main/PROGRESS.md before installing. The container and MCP service are under development.
Docker target: docker run -p 4000:4000 trigloop/trigloop
Agent setup for Claude Code, Codex and Cursor: use a scoped token and an MCP stdio client.
Manifest reference: ${absolute('docs/manifest-spec/')}
Tool reference: ${absolute('agents/')}
OpenAPI on the running instance: http://localhost:4000/api/openapi.json

Never request a user's credentials. Return a human approval link for connections and enabling workflows.

## Integrations
${integrations.map((m) => '- ' + m.name + ' ' + absolute('integrations/' + m.id + '/')).join('\n')}

${agentSpec}`,
    { headers: { 'content-type': 'text/plain; charset=utf-8' } },
  )
}
