import { useState } from 'react'
import { z } from 'zod'
import {
  PageHeader,
  Stack,
  Card,
  CardBody,
  Button,
  Inline,
  Alert,
  Timestamp,
  StatusPill,
} from '@trigloop/ui'
import { DataInspector } from '@trigloop/schema-form'
import { api, useData, useConnections, useIntegration, type Workflow } from '../api'
import { Pending, useTask } from '../shared'
import { Credentials } from '../connections/ConnectionDialog'

export const approval = z.object({
  id: z.string(),
  kind: z.string(),
  status: z.string(),
  expiresAt: z.number(),
  payload: z.record(z.unknown()),
})
type Approval = z.infer<typeof approval> & { workflow?: Workflow }
const titles: Record<string, string> = {
  'connection.create': 'Connect an account',
  'connection.reconnect': 'Reconnect an account',
  'workflow.enable': 'Enable workflow',
  'action.run': 'Run a destructive action',
  'integration.install': 'Install an integration',
  'token.scope': 'Change token permissions',
}
export function ApprovalPage({ id }: { id: string }) {
  const path = '/approvals/' + id,
    query = useData<Approval>(path)
  const task = useTask()
  const [finished, set] = useState('')
  if (!query.data) return <Pending error={query.error} retry={() => query.refetch()} />
  const { kind, status, expiresAt, payload, workflow } = query.data
  const decision = (approve: boolean, connectionId?: string) =>
    task.run(async () => {
      const result = await api<Approval>(path + '/decision', 'POST', { approve, connectionId })
      set(result.status)
    })
  const connection = kind.startsWith('connection.')
  return (
    <Stack gap={24} className="approval">
      <PageHeader
        title={titles[kind] ?? 'Review request'}
        description="An agent requested your permission."
      />
      {finished || status !== 'pending' ? (
        <Card>
          <CardBody>
            <Stack>
              <Inline>
                Request <StatusPill status={finished || status} />
              </Inline>
              <a
                href={
                  workflow
                    ? '/workflows/' + workflow.id
                    : connection
                      ? '/connections'
                      : '/settings/audit'
                }
              >
                {workflow ? 'Open workflow' : connection ? 'View connections' : 'View audit log'}
              </a>
            </Stack>
          </CardBody>
        </Card>
      ) : (
        <Card>
          <CardBody>
            <Stack gap={20}>
              <Inline>
                Expires <Timestamp value={expiresAt} />
              </Inline>
              {workflow && (
                <>
                  <h2>{workflow.name}</h2>
                  <Alert tone="warning">
                    Enabling this workflow can send data to other services. Review the steps and
                    destinations.
                  </Alert>
                  <DataInspector value={workflow.definition} />
                </>
              )}
              {kind === 'integration.install' && (
                <Alert tone="warning">
                  Review the endpoints, authorization settings and action permissions. This
                  integration becomes available to the instance.
                </Alert>
              )}
              {connection ? (
                <Connect payload={payload} approve={(id) => decision(true, id)} />
              ) : (
                !workflow && <DataInspector value={payload} />
              )}
              {task.message}
              <Inline className="tl-between">
                <Button variant="secondary" disabled={task.busy} onClick={() => decision(false)}>
                  Reject
                </Button>
                {!connection && (
                  <Button
                    variant={kind === 'action.run' ? 'danger' : 'primary'}
                    loading={task.busy}
                    onClick={() => decision(true)}
                  >
                    Approve
                  </Button>
                )}
              </Inline>
            </Stack>
          </CardBody>
        </Card>
      )}
    </Stack>
  )
}
function Connect({
  payload,
  approve,
}: {
  payload: Record<string, unknown>
  approve: (id: string) => void
}) {
  const m = useIntegration(String(payload.integrationId)),
    list = useConnections()
  if (!m.data || !list.data) return <Pending error={m.error ?? list.error} />
  const existing = list.data.find((c) => c.id === payload.connectionId)
  const connected = list.data.find(
    (c) =>
      c.id === new URLSearchParams(location.search).get('connected') &&
      c.integrationId === payload.integrationId,
  )
  return (
    <Stack>
      <Alert>
        Only this workspace receives your credentials. Saving the connection approves the request.
      </Alert>
      {connected ? (
        <Button onClick={() => approve(connected.id)}>Approve {connected.label}</Button>
      ) : (
        <Credentials
          m={m.data}
          existing={existing}
          close={() => {}}
          onSave={(c) => approve(c.id)}
        />
      )}
    </Stack>
  )
}
