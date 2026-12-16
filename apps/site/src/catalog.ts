import { IntegrationRegistry } from '@trigloop/schema/registry'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
export const root = resolve(process.cwd(), '../..')
export const integrations = IntegrationRegistry.loadFromDir(
  resolve(root, 'integrations'),
  false,
).list()
export const spec = readFileSync(resolve(root, 'docs/handover/03-integration-manifest.md'), 'utf8')
export const agentSpec = readFileSync(
  resolve(root, 'docs/handover/05-data-model-and-api.md'),
  'utf8',
)
  .split('### MCP server')[1]
  .split('### CLI')[0]
