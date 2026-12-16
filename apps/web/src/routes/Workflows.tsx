import { useState } from 'react'
import { Plus, Workflow as Flow, Activity } from 'lucide-react'
import {
  PageHeader,
  Button,
  Inline,
  Stack,
  Dialog,
  ConfirmDialog,
  Table,
  Field,
  TextInput,
  Switch,
  Timestamp,
  IntegrationIcon,
  EmptyState,
  StatusPill,
} from '@trigloop/ui'
import { useWorkflows, useCatalog, icon, go, api, type Workflow } from '../api'
import { Pending, useTask } from '../shared'

export function Workflows() {
  const query = useWorkflows(),
    list = useCatalog(),
    task = useTask()
  const [open, set] = useState(false),
    [name, rename] = useState('')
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
  const create = (
    <Button iconLeft={<Plus size={16} />} onClick={() => set(true)}>
      New workflow
    </Button>
  )
  const change = (w: Workflow, action?: string) =>
    task.run(async () => {
      await api('/workflows/' + w.id + (action ? '/' + action : ''), action ? 'POST' : 'DELETE')
      await query.refetch()
    })
  return (
    <Stack gap={24}>
      <PageHeader
        title="Workflows"
        description="Build and manage your automations."
        actions={query.data.length ? create : undefined}
      />
      {!open && task.message}
      {query.data.length ? (
        <Table
          rows={query.data}
          rowKey={(r) => r.id}
          columns={[
            {
              label: 'Workflow',
              sort: (w) => w.name,
              render: (w) => {
                const m = list.data!.find((i) => i.id === w.definition.trigger?.integrationId)
                return (
                  <Inline>
                    {m ? <IntegrationIcon {...icon(m)} /> : <Flow size={20} />}
                    <Stack gap={2}>
                      <a className="row-link" href={'/workflows/' + w.id}>
                        {w.name}
                      </a>
                      <small>
                        {m?.name ?? 'Choose a trigger'} · {w.definition.steps.length} steps
                      </small>
                    </Stack>
                  </Inline>
                )
              },
            },
            {
              label: 'Enabled',
              render: (w) => (
                <Switch
                  aria-label={'Enable ' + w.name}
                  checked={w.enabled}
                  disabled={task.busy}
                  onCheckedChange={(v) => change(w, v ? 'enable' : 'disable')}
                />
              ),
            },
            {
              label: 'Last run',
              render: (w) => (w.lastRun ? <StatusPill status={w.lastRun} /> : '—'),
            },
            {
              label: 'Updated',
              sort: (w) => w.updatedAt,
              render: (w) => <Timestamp value={w.updatedAt} />,
            },
            {
              label: 'Actions',
              render: (w) => (
                <Inline>
                  <Button
                    size="sm"
                    variant="secondary"
                    iconLeft={<Activity size={14} />}
                    onClick={() => go('/workflows/' + w.id + '/runs')}
                  >
                    Runs
                  </Button>
                  <ConfirmDialog
                    title="Delete workflow?"
                    description={'This removes ' + w.name + ' and its run history.'}
                    confirmLabel="Delete"
                    onConfirm={() => change(w)}
                    trigger={
                      <Button size="sm" variant="ghost">
                        Delete
                      </Button>
                    }
                  />
                </Inline>
              ),
            },
          ]}
        />
      ) : (
        <EmptyState
          icon={<Flow size={32} />}
          title="Create your first workflow"
          body="Choose a trigger and add the steps that follow."
          action={create}
        />
      )}
      <Dialog title="New workflow" open={open} onOpenChange={set}>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void task.run(async () => {
              const w = await api<Workflow>('/workflows', 'POST', { name })
              go('/workflows/' + w.id)
            })
          }}
        >
          <Stack>
            <Field label="Workflow name">
              <TextInput
                autoFocus
                placeholder="Name your workflow"
                value={name}
                onChange={(e) => rename(e.target.value)}
              />
            </Field>
            {task.message}
            <Button type="submit" loading={task.busy} disabled={!name.trim()}>
              Create workflow
            </Button>
          </Stack>
        </form>
      </Dialog>
    </Stack>
  )
}
