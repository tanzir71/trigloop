import { useState } from 'react'
import { z } from 'zod'
import {
  Stack,
  Inline,
  PageHeader,
  Table,
  Button,
  Dialog,
  CopyButton,
  MultiSelect,
  TextInput,
  Field,
  CodeBlock,
  Timestamp,
  ConfirmDialog,
  Alert,
  Pagination,
} from '@trigloop/ui'
import { useData, api } from '../api'
import { Pending, useTask } from '../shared'

export const tokenSchema = z.object({
  id: z.string(),
  name: z.string(),
  scopes: z.array(z.string()),
  lastUsedAt: z.number().nullable(),
  prefix: z.string(),
})
type Token = z.infer<typeof tokenSchema>
export function Tokens() {
  const query = useData<Token[]>('/tokens'),
    task = useTask()
  const [name, set] = useState(''),
    [shown, show] = useState(false),
    [secret, reveal] = useState('')
  const [scopes, select] = useState(['read', 'build', 'run'])
  if (!query.data) return <Pending error={query.error} retry={() => query.refetch()} />
  function close() {
    show(false)
    reveal('')
    set('')
    task.clear()
  }
  return (
    <Stack gap={24}>
      <a href="/settings">← Settings</a>
      <PageHeader
        title="API tokens"
        actions={<Button onClick={() => show(true)}>Create token</Button>}
      />
      {!shown && task.message}
      <Table
        rows={query.data}
        rowKey={(t) => t.id}
        empty="No active tokens"
        columns={[
          {
            label: 'Name',
            render: (t) => (
              <Stack gap={3}>
                <strong>{t.name}</strong>
                <small>{t.prefix}…</small>
              </Stack>
            ),
          },
          { label: 'Scopes', render: (t) => t.scopes.join(', ') },
          {
            label: 'Last used',
            render: (t) => (t.lastUsedAt ? <Timestamp value={t.lastUsedAt} /> : 'Never'),
          },
          {
            label: 'Access',
            render: (t) => (
              <ConfirmDialog
                title="Revoke this token?"
                description={t.name}
                trigger={
                  <Button size="sm" variant="secondary">
                    Revoke
                  </Button>
                }
                confirmLabel="Revoke token"
                onConfirm={() =>
                  task.run(async () => {
                    await api('/tokens/' + t.id, 'DELETE')
                    await query.refetch()
                  })
                }
              />
            ),
          },
        ]}
      />
      <Dialog
        open={shown}
        title={secret ? 'Copy your token' : 'Create API token'}
        onOpenChange={(v) => {
          if (!v) close()
        }}
      >
        {secret ? (
          <Stack>
            <Alert tone="warning">This value is shown once. Store it securely.</Alert>
            <CodeBlock>{secret}</CodeBlock>
            <Inline>
              <CopyButton text={secret} />
              <Button onClick={close}>Done</Button>
            </Inline>
          </Stack>
        ) : (
          <>
            <Field label="Token name">
              <TextInput value={name} onChange={(e) => set(e.target.value)} />
            </Field>
            <Field label="Scopes" helpText="Use Ctrl or Command to select multiple scopes.">
              <MultiSelect
                value={scopes}
                options={['read', 'build', 'run', 'admin'].map((value) => ({
                  label: value,
                  value,
                }))}
                onChange={(e) => select(Array.from(e.target.selectedOptions, (o) => o.value))}
              />
            </Field>
            {task.message}
            <Button
              disabled={!name.trim() || !scopes.length}
              loading={task.busy}
              onClick={() =>
                task.run(async () => {
                  const data = await api<{ token: string }>('/tokens', 'POST', { name, scopes })
                  reveal(data.token)
                  await query.refetch()
                })
              }
            >
              Generate token
            </Button>
          </>
        )}
      </Dialog>
    </Stack>
  )
}
export const auditSchema = z.object({
  id: z.string(),
  actor: z.string(),
  action: z.string(),
  createdAt: z.number(),
  targetId: z.string().nullable(),
  targetType: z.string(),
})
type AuditRow = z.infer<typeof auditSchema>
export function Audit() {
  const [filter, set] = useState(''),
    [pages, change] = useState<string[]>([])
  const params = new URLSearchParams()
  if (filter) params.set('actor', filter)
  if (pages.length) params.set('cursor', pages.at(-1)!)
  const query = useData<{ items: AuditRow[]; nextCursor?: string }>('/audit?' + params)
  const rows = query.data
  const select = (actor: string) => {
    set(actor)
    change([])
  }
  return (
    <Stack gap={24}>
      <a href="/settings">← Settings</a>
      <PageHeader title="Audit log" description="Select an actor to see only their activity." />
      {filter && (
        <Inline>
          {filter}
          <Button variant="secondary" size="sm" onClick={() => select('')}>
            Clear filter
          </Button>
        </Inline>
      )}
      {!rows ? (
        <Pending error={query.error} retry={() => query.refetch()} />
      ) : (
        <Table
          rows={rows.items}
          rowKey={(r) => r.id}
          empty="No matching events"
          columns={[
            { label: 'When', render: (r) => <Timestamp value={r.createdAt} /> },
            {
              label: 'Actor',
              render: (r) => (
                <Button variant="ghost" size="sm" onClick={() => select(r.actor)}>
                  {r.actor}
                </Button>
              ),
            },
            { label: 'Action', render: (r) => r.action },
            { label: 'Target', render: (r) => r.targetId ?? r.targetType },
          ]}
        />
      )}
      {(pages.length > 0 || rows?.nextCursor) && (
        <Pagination
          page={pages.length + 1}
          onPrevious={pages.length ? () => change(pages.slice(0, -1)) : undefined}
          onNext={rows?.nextCursor ? () => change([...pages, rows.nextCursor!]) : undefined}
        />
      )}
    </Stack>
  )
}
