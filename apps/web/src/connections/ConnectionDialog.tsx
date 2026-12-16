import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { defaults, type Values, type IntegrationManifest } from '@trigloop/schema'
import {
  Button,
  Stack,
  Inline,
  Dialog,
  TextInput,
  Field,
  Combobox,
  Alert,
  IntegrationIcon,
} from '@trigloop/ui'
import { SchemaForm } from '@trigloop/schema-form'
import { api, icon, choices, useCatalog, useIntegration, type Connection } from '../api'
import { useTask, Pending } from '../shared'

type Props = {
  integrationId?: string
  existing?: Connection
  close: () => void
  onSave?: (row: Connection) => void
}
export function ConnectionDialog(props: Props) {
  const [id, setId] = useState(props.existing?.integrationId ?? props.integrationId ?? '')
  const list = useCatalog(),
    query = useIntegration(id)
  const integrations = list.data?.filter((m) => m.authType !== 'none') ?? []
  return (
    <Dialog
      open
      title={props.existing ? 'Edit connection' : 'New connection'}
      onOpenChange={(v) => {
        if (!v) props.close()
      }}
    >
      {!props.existing &&
        !props.integrationId &&
        (list.data ? (
          <Field label="Integration">
            <Combobox
              placeholder="Choose an integration"
              value={id}
              options={choices(integrations)}
              onValueChange={setId}
            />
          </Field>
        ) : (
          <Pending error={list.error} />
        ))}
      {id &&
        (query.data ? (
          <Credentials key={id} m={query.data} {...props} />
        ) : (
          <Pending error={query.error} />
        ))}
    </Dialog>
  )
}
export function Credentials({ m, existing, close, onSave }: { m: IntegrationManifest } & Props) {
  const fields = m.auth.type === 'none' ? [] : (m.auth.fields ?? [])
  const [values, set] = useState<Values>(() => defaults(fields, existing?.values))
  const [label, rename] = useState(existing?.label ?? m.name)
  const [result, show] = useState<{ ok: boolean; message: string }>()
  const task = useTask(),
    cache = useQueryClient()
  if (m.auth.type === 'oauth2') {
    const params = new URLSearchParams({ label, returnTo: location.pathname })
    if (existing) params.set('connectionId', existing.id)
    return (
      <Stack>
        <Field label="Connection name">
          <TextInput value={label} onChange={(e) => rename(e.target.value)} />
        </Field>
        <Button
          disabled={!label.trim()}
          onClick={() => location.assign('/api/oauth/' + m.id + '/start?' + params)}
        >
          {existing ? 'Reconnect with ' : 'Connect with '}
          {m.name}
        </Button>
      </Stack>
    )
  }
  const test = () =>
    task.run(async () => {
      const saved = existing && JSON.stringify(values) === JSON.stringify(existing.values)
      const checked = await api<{ ok: boolean; message: string }>(
        saved ? '/connections/' + existing.id + '/test' : '/connections/test',
        'POST',
        saved ? undefined : { integrationId: m.id, values, connectionId: existing?.id },
      )
      show(checked)
    })
  const save = () =>
    task.run(async () => {
      const row = await api<Connection>(
        existing ? '/connections/' + existing.id : '/connections',
        existing ? 'PATCH' : 'POST',
        { integrationId: m.id, values, label },
      )
      await cache.invalidateQueries({ queryKey: ['/connections'] })
      onSave?.(row)
      close()
    })
  return (
    <Stack>
      <Inline>
        <IntegrationIcon {...icon(m)} />
        <strong>{m.name}</strong>
      </Inline>
      <Field label="Connection name">
        <TextInput value={label} onChange={(e) => rename(e.target.value)} />
      </Field>
      <SchemaForm
        fields={fields}
        value={values}
        context={{ mode: 'auth' }}
        onChange={(next) => {
          show(undefined)
          set(next)
        }}
      />
      {task.message}
      {result && <Alert tone={result.ok ? 'success' : 'danger'}>{result.message}</Alert>}
      <Inline className="tl-between">
        <Button variant="secondary" disabled={task.busy} onClick={test}>
          Test connection
        </Button>
        <Button disabled={task.busy || !label.trim() || result?.ok === false} onClick={save}>
          Save connection
        </Button>
      </Inline>
    </Stack>
  )
}
