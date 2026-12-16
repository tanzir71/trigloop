import { useState } from 'react'
import { Card, CardBody, CardHeader, Section, Stack } from '@trigloop/ui'
import { SchemaForm } from '@trigloop/schema-form'
import type { FieldSpec, Values } from '@trigloop/schema'
import { galleryApi } from './load-manifests'
const manifests = galleryApi.list()
function Example({
  fields,
  title,
  auth = false,
}: {
  fields: FieldSpec[]
  title: string
  auth?: boolean
}) {
  const [value, set] = useState<Values>({})
  return (
    <Stack>
      <strong>{title}</strong>
      <SchemaForm
        fields={fields}
        value={value}
        onChange={set}
        context={{
          mode: auth ? 'auth' : 'config',
          loadOptions: galleryApi.loadOptions,
          loadFields: galleryApi.loadFields,
          tokenCatalog: [{ id: 'previous', label: 'Previous', paths: ['trigger.id'] }],
        }}
      />
    </Stack>
  )
}
export function ManifestGallery() {
  return (
    <Section title="Manifests">
      {manifests.map((m) => (
        <Card key={m.id}>
          <CardHeader>
            <h3>{m.name}</h3>
          </CardHeader>
          <CardBody>
            <Stack gap={24}>
              <Example
                title="Authentication"
                auth
                fields={'fields' in m.auth ? (m.auth.fields ?? []) : []}
              />
              {[...m.triggers, ...m.actions].map((op) => (
                <Example key={op.key} title={op.name} fields={op.inputs} />
              ))}
            </Stack>
          </CardBody>
        </Card>
      ))}
      <Example
        title="Additional field types"
        fields={[
          { key: 'attachment', label: 'Attachment', type: 'file' },
          { key: 'remote', label: 'Remote schema', type: 'dynamic' },
          {
            key: 'asset',
            label: 'Resource',
            type: 'resource',
            resource: { modes: ['id'], idPattern: '.+' },
          },
        ]}
      />
    </Section>
  )
}
