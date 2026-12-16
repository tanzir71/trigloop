import { useState } from 'react'
import { Plus, Plug } from 'lucide-react'
import {
  PageHeader,
  Button,
  Table,
  IntegrationIcon,
  Inline,
  Stack,
  StatusPill,
  Timestamp,
  EmptyState,
  Alert,
  ConfirmDialog,
} from '@trigloop/ui'
import { useConnections, useCatalog, icon, api, type Connection } from '../api'
import { ConnectionDialog } from '../connections/ConnectionDialog'
import { useTask, Pending } from '../shared'
export function Connections() {
  const query = useConnections(),
    list = useCatalog(),
    task = useTask()
  const [edit, select] = useState<Connection | 'new'>(),
    [notice, tell] = useState('')
  if (!query.data || !list.data)
    return (
      <Pending
        error={query.error ?? list.error}
        retry={() => {
          void query.refetch()
          void list.refetch()
        }}
      />
    )
  const add = (
    <Button iconLeft={<Plus size={16} />} onClick={() => select('new')}>
      New connection
    </Button>
  )
  return (
    <Stack gap={24}>
      <PageHeader
        title="Connections"
        description="Manage the accounts your workflows can use."
        actions={query.data.length ? add : undefined}
      />
      {task.message}
      {notice && <Alert>{notice}</Alert>}
      {query.data.length ? (
        <Table
          rows={query.data}
          rowKey={(r) => r.id}
          columns={[
            {
              label: 'Connection',
              sort: (r) => r.label,
              render: (r) => {
                const m = list.data!.find((i) => i.id === r.integrationId)
                return (
                  <Inline>
                    {m && <IntegrationIcon {...icon(m)} />}
                    <Stack gap={2}>
                      <strong>{r.label}</strong>
                      <small>{m?.name}</small>
                    </Stack>
                  </Inline>
                )
              },
            },
            { label: 'Status', render: (r) => <StatusPill status={r.status} /> },
            {
              label: 'Last tested',
              render: (r) => (r.lastTestedAt ? <Timestamp value={r.lastTestedAt} /> : 'Never'),
            },
            {
              label: 'Actions',
              render: (r) => (
                <Inline>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={task.busy}
                    onClick={() =>
                      task.run(async () => {
                        const res = await api<{ message: string }>(
                          '/connections/' + r.id + '/test',
                          'POST',
                        )
                        tell(res.message)
                        await query.refetch()
                      })
                    }
                  >
                    Test
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => select(r)}>
                    Edit
                  </Button>
                  <ConfirmDialog
                    title="Delete connection?"
                    description={r.label}
                    trigger={
                      <Button size="sm" variant="ghost">
                        Remove
                      </Button>
                    }
                    confirmLabel="Delete"
                    onConfirm={() =>
                      task.run(async () => {
                        await api('/connections/' + r.id, 'DELETE')
                        await query.refetch()
                      })
                    }
                  />
                </Inline>
              ),
            },
          ]}
        />
      ) : (
        <EmptyState
          icon={<Plug />}
          title="No connected accounts"
          action={add}
          body="Add a connection to use it across workflows."
        />
      )}
      {edit && (
        <ConnectionDialog
          existing={edit === 'new' ? undefined : edit}
          close={() => select(undefined)}
          onSave={(r) => tell(r.label + ' saved')}
        />
      )}
    </Stack>
  )
}
