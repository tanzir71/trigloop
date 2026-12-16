import { IntegrationRegistry } from '@trigloop/schema/registry'
try {
  const registry = IntegrationRegistry.loadFromDir(
    process.env.INTEGRATIONS_DIR ?? 'integrations',
    false,
  )
  console.log(
    'Valid manifests:',
    registry
      .list()
      .map((m) => m.id)
      .join(', '),
  )
} catch (error) {
  console.error((error as Error).message)
  process.exitCode = 1
}
