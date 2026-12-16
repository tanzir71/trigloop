import { Store, loadConfig } from '@trigloop/db'
import { IntegrationRegistry } from '@trigloop/schema/registry'
import { work } from './worker'
const config = loadConfig()
const registry = IntegrationRegistry.loadFromDir(
  config.INTEGRATIONS_DIR,
  config.NODE_ENV === 'production',
)
const store = new Store(config)
const shutdown = new AbortController()
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => shutdown.abort())
try {
  await work({ store, registry }, shutdown.signal)
} finally {
  store.close()
}
