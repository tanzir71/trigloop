import { useState } from 'react'
import { ArrowUpRight, Layers3, Plug } from 'lucide-react'
import {
  PageHeader,
  Stack,
  Grid,
  SearchInput,
  Card,
  CardBody,
  Inline,
  IntegrationIcon,
  Badge,
  Tabs,
  Button,
  Section,
} from '@trigloop/ui'
import { SchemaForm } from '@trigloop/schema-form'
import { useCatalog, icon, useIntegration } from '../api'
import { Pending, Nothing } from '../shared'
import { ConnectionDialog } from '../connections/ConnectionDialog'

export function Catalog() {
  const list = useCatalog()
  const [q, set] = useState(''),
    [category, select] = useState('all')
  if (!list.data) return <Pending error={list.error} retry={() => list.refetch()} />
  const cats = ['all', ...new Set(list.data.map((m) => m.category))]
  const visible = list.data.filter(
    (m) =>
      (category === 'all' || m.category === category) &&
      [m.name, m.description, m.category].join(' ').toLowerCase().includes(q.trim().toLowerCase()),
  )
  return (
    <Stack gap={28}>
      <PageHeader
        title="Integrations"
        description="Explore triggers and actions for your workflows."
      />
      <SearchInput
        aria-label="Search integrations"
        placeholder="Search integrations"
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      <Tabs
        value={category}
        label="Categories"
        onValueChange={select}
        items={cats.map((value) => ({
          value,
          label:
            value.length <= 3 && value !== 'all'
              ? value.toUpperCase()
              : value.charAt(0).toUpperCase() + value.slice(1),
        }))}
      />
      {visible.length ? (
        <Grid min={272}>
          {visible.map((m) => (
            <a key={m.id} className="catalog-link" href={'/integrations/' + m.id}>
              <Card>
                <CardBody>
                  <Stack gap={16}>
                    <Inline className="tl-between">
                      <IntegrationIcon {...icon(m)} />
                      <ArrowUpRight size={17} />
                    </Inline>
                    <Stack gap={6}>
                      <h3>{m.name}</h3>
                      <p className="tl-muted">{m.description}</p>
                    </Stack>
                    <Inline>
                      <Badge>
                        {m.triggerCount} {m.triggerCount === 1 ? 'trigger' : 'triggers'}
                      </Badge>
                      <Badge>
                        {m.actionCount} {m.actionCount === 1 ? 'action' : 'actions'}
                      </Badge>
                    </Inline>
                  </Stack>
                </CardBody>
              </Card>
            </a>
          ))}
        </Grid>
      ) : (
        <Nothing
          title="No integrations match your search"
          action={
            <Button
              variant="secondary"
              onClick={() => {
                set('')
                select('all')
              }}
            >
              Clear filters
            </Button>
          }
        />
      )}
    </Stack>
  )
}
export function Integration({ id }: { id: string }) {
  const query = useIntegration(id)
  const [open, set] = useState(false)
  if (!query.data) return <Pending error={query.error} retry={() => query.refetch()} />
  const m = query.data
  const connect = m.auth.type !== 'none'
  const items = (['triggers', 'actions'] as const).map((group) => {
    const ops = m[group].filter((op) => !op.hidden)
    return {
      label: (group === 'triggers' ? 'Triggers' : 'Actions') + ' (' + ops.length + ')',
      value: group,
      content: ops.length ? (
        <Grid min={320}>
          {ops.map((op) => (
            <Card key={op.key}>
              <CardBody>
                <Section title={op.name} description={op.description}>
                  {op.inputs.length ? (
                    <SchemaForm
                      fields={op.inputs}
                      value={{}}
                      context={{ mode: 'config', readOnly: true }}
                    />
                  ) : (
                    <p className="tl-muted">No configuration needed.</p>
                  )}
                </Section>
              </CardBody>
            </Card>
          ))}
        </Grid>
      ) : (
        <Nothing title={'No ' + group + ' available'} />
      ),
    }
  })
  return (
    <Stack gap={24}>
      <Inline>
        <Layers3 size={16} />
        <a href="/integrations">Integrations</a>
      </Inline>
      <PageHeader
        title={
          <Inline>
            <IntegrationIcon {...icon(m)} />
            {m.name}
          </Inline>
        }
        description={m.description}
        actions={
          connect && (
            <Button iconLeft={<Plug size={16} />} onClick={() => set(true)}>
              Connect
            </Button>
          )
        }
      />
      <Tabs
        defaultValue={m.triggers.some((t) => !t.hidden) ? 'triggers' : 'actions'}
        items={[
          ...items,
          {
            value: 'auth',
            label: 'Auth',
            content: (
              <Card>
                <CardBody>
                  {m.auth.type === 'none' ? (
                    'No account required.'
                  ) : (
                    <Section title={m.auth.label ?? m.auth.type}>
                      <SchemaForm
                        fields={m.auth.fields ?? []}
                        value={{}}
                        context={{ mode: 'auth', readOnly: true }}
                      />
                    </Section>
                  )}
                </CardBody>
              </Card>
            ),
          },
        ]}
      />
      {open && <ConnectionDialog integrationId={id} close={() => set(false)} />}
    </Stack>
  )
}
