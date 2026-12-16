import { useState } from 'react'
import { RotateCw } from 'lucide-react'
import { DataInspector } from '@trigloop/schema-form'
import {
  Stack,
  Inline,
  PageHeader,
  Select,
  Table,
  Button,
  Pagination,
  Timestamp,
  Duration,
  StatusPill,
  Stepper,
  Card,
  CardBody,
  Alert,
  Section,
  IntegrationIcon,
  ConfirmDialog,
} from '@trigloop/ui'
import {
  type RunDetail,
  type Run,
  api,
  icon,
  go,
  useData,
  useManifests,
  useWorkflows,
  runList,
  runDetail,
} from '../api'
import { Pending, Nothing, useTask } from '../shared'
import type { z } from 'zod'
function Elapsed({ run }: { run: Pick<Run, 'startedAt' | 'finishedAt'> }) {
  return run.startedAt && run.finishedAt ? <Duration ms={run.finishedAt - run.startedAt} /> : <>—</>
}
function Replay({ id }: { id: string }) {
  const task = useTask()
  return (
    <>
      <ConfirmDialog
        trigger={
          <Button
            size="sm"
            variant="secondary"
            disabled={task.busy}
            iconLeft={<RotateCw size={14} />}
          >
            Replay
          </Button>
        }
        title="Replay run?"
        description="This sends the same event through the current workflow. Actions may run again."
        confirmLabel="Replay"
        onConfirm={() =>
          task.run(async () => {
            const res = await api<{ id: string }>('/runs/' + id + '/replay', 'POST')
            go('/runs/' + res.id)
          })
        }
      />
      {task.message}
    </>
  )
}
export function Runs({ id }: { id?: string }) {
  const list = useWorkflows(),
    [filter, set] = useState(''),
    [pages, change] = useState<string[]>([])
  const query = new URLSearchParams()
  if (filter) query.set('status', filter)
  if (pages.length) query.set('cursor', pages.at(-1)!)
  const selected = id ?? list.data?.[0]?.id
  const data = useData<z.infer<typeof runList>>(
    '/workflows/' + selected + '/runs?' + query,
    4000,
    !!selected,
  )
  if (!list.data) return <Pending error={list.error} retry={() => list.refetch()} />
  if (!selected)
    return <Nothing title="No workflows yet" action={<a href="/workflows">Create a workflow</a>} />
  const result = data.data
  return (
    <Stack gap={24}>
      <PageHeader
        title="Run history"
        actions={<a href={'/workflows/' + selected}>Open workflow →</a>}
      />
      <Inline className="run-filters">
        <Select
          aria-label="Workflow"
          value={selected}
          options={list.data.map((w) => ({ label: w.name, value: w.id }))}
          onChange={(e) => go('/workflows/' + e.target.value + '/runs')}
        />
        <Select
          aria-label="Filter by status"
          placeholder="All statuses"
          value={filter}
          options={['queued', 'running', 'success', 'failed', 'filtered'].map((value) => ({
            label: value,
            value,
          }))}
          onChange={(e) => {
            set(e.target.value)
            change([])
          }}
        />
      </Inline>
      {!result ? (
        <Pending error={data.error} retry={() => data.refetch()} />
      ) : result.items.length ? (
        <Table
          rows={result.items}
          rowKey={(r) => r.id}
          columns={[
            {
              label: 'Run',
              render: (r) => (
                <a href={'/runs/' + r.id} className="row-link">
                  {r.id.slice(-8)}
                </a>
              ),
            },
            { label: 'Status', render: (r) => <StatusPill status={r.status} /> },
            { label: 'Received', render: (r) => <Timestamp value={r.createdAt} /> },
            { label: 'Duration', render: (r) => <Elapsed run={r} /> },
            { label: 'Actions', render: (r) => <Replay id={r.id} /> },
          ]}
        />
      ) : (
        <Nothing title={filter ? 'No matching runs' : 'No runs yet'} />
      )}
      {!!(pages.length || result?.nextCursor) && (
        <Pagination
          page={pages.length + 1}
          onPrevious={pages.length ? () => change(pages.slice(0, -1)) : undefined}
          onNext={result?.nextCursor ? () => change([...pages, result.nextCursor!]) : undefined}
        />
      )}
    </Stack>
  )
}
export function RunPage({ id }: { id: string }) {
  const query = useData<z.infer<typeof runDetail>>('/runs/' + id, 2500)
  const task = useTask()
  if (!query.data) return <Pending error={query.error} retry={() => query.refetch()} />
  const run = query.data
  return (
    <Stack gap={24}>
      <Inline className="tl-between">
        <a href={'/workflows/' + run.workflowId + '/runs'}>← Run history</a>
        {run.replayOf && <a href={'/runs/' + run.replayOf}>Original run</a>}
      </Inline>
      <PageHeader
        title={'Run ' + id.slice(-8)}
        actions={
          <Inline>
            <StatusPill status={run.status} />
            <Replay id={id} />
          </Inline>
        }
      />
      <Inline>
        Version {run.workflowVersion} · <Timestamp value={run.createdAt} /> · <Elapsed run={run} />
      </Inline>
      {task.message}
      {run.canRedrive && (
        <Button
          onClick={() =>
            task.run(async () => {
              await api('/runs/' + id + '/redrive', 'POST')
              await query.refetch()
            })
          }
        >
          Resume job
        </Button>
      )}
      {run.error && <Alert tone="danger">{run.error.message}</Alert>}
      <Attempts run={run} />
    </Stack>
  )
}
function Attempts({ run }: { run: RunDetail }) {
  const registry = useManifests(run.steps.map((s) => s.integrationId))
  return (
    <Stepper className="attempts">
      <Card>
        <CardBody>
          <details>
            <summary>Trigger event</summary>
            <DataInspector value={run.trigger} />
          </details>
        </CardBody>
      </Card>
      {run.steps.map((s) => {
        const m = registry.map.get(s.integrationId),
          op = registry.getOperation(s.integrationId, s.operationKey)
        return (
          <Card key={s.id}>
            <CardBody>
              <details open={!!s.error}>
                <summary>
                  <Inline>
                    {m && <IntegrationIcon {...icon(m)} />}
                    <strong>{op?.name ?? s.operationKey}</strong>
                    <small>Attempt {s.attempt}</small>
                    <StatusPill status={s.status} />
                    <Elapsed run={s} />
                  </Inline>
                </summary>
                <Stack>
                  {s.error && <Alert tone="danger">{s.error.message}</Alert>}
                  {s.warnings?.map((message, i) => (
                    <Alert key={i} tone="warning">
                      {message}
                    </Alert>
                  ))}
                  <Section title="Input">
                    <DataInspector value={s.input} />
                  </Section>
                  {s.output != null && (
                    <Section title="Output">
                      <DataInspector value={s.output} />
                    </Section>
                  )}
                  {s.raw != null && (
                    <details>
                      <summary>HTTP response</summary>
                      <DataInspector value={s.raw} />
                    </details>
                  )}
                </Stack>
              </details>
            </CardBody>
          </Card>
        )
      })}
      {!run.steps.length && <Nothing title="No steps recorded yet" />}
    </Stepper>
  )
}
