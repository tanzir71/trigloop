import { IntegrationRegistry } from '@trigloop/schema/registry'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
export const root = resolve(process.cwd(), '../..')
export const integrations = IntegrationRegistry.loadFromDir(
  resolve(root, 'integrations'),
  false,
).list()
export const spec = readFileSync(resolve(root, 'docs/handover/03-integration-manifest.md'), 'utf8')
export { tools } from '@trigloop/mcp/tools'
