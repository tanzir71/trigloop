import { IntegrationManifestSchema } from '@trigloop/schema'
const fixtures = import.meta.glob('../../../../integrations/*/manifest.json', {
  eager: true,
  import: 'default',
})
export const galleryApi = {
  list: () => Object.values(fixtures).map((f) => IntegrationManifestSchema.parse(f)),
  async loadOptions() {
    return [{ value: 'first', label: 'First option' }]
  },
  async loadFields() {
    return [{ type: 'string' as const, key: 'example', label: 'Example field' }]
  },
}
