import { useState } from 'react'
import { ArrowRight, Plus, Play } from 'lucide-react'
import {
  defaults,
  type IntegrationManifest,
  type ActionSpec,
  type TriggerSpec,
} from '@trigloop/schema'
import { SchemaForm, DataInspector, type TokenCatalog } from '@trigloop/schema-form'
import {
  Stack,
  Inline,
  Button,
  Alert,
  Drawer,
  Tabs,
  Field,
  Combobox,
  Select,
  TextInput,
  CopyButton,
  ConfirmDialog,
} from '@trigloop/ui'
import {
  api,
  choices,
  useIntegration,
  useConnections,
  type Step,
  type Workflow,
  type Summary,
} from '../api'
import { Pending, useTask } from '../shared'
import { ConnectionDialog } from '../connections/ConnectionDialog'

type Props = {
  row: Workflow
  step: Step
  catalog: Summary[]
  tokens: TokenCatalog
  output?: unknown
  change: (step: Step) => void
  close: () => void
  remove: () => void
  flush: () => Promise<Workflow>
  tested: (v: unknown) => void
  saveError?: Error
}
export function StepDrawer(props: Props) {
  const { row, step, close, change, catalog } = props
  const trigger = step.id === 'trigger'
  const [selected, select] = useState(step.integrationId)
  const [tab, setTab] = useState('setup')
  const [open, toggle] = useState(false)
  const query = useIntegration(selected),
    connections = useConnections()
  const m = query.data
  const ops = (m ? (trigger ? m.triggers : m.actions) : []).filter((o) => !o.hidden)
  const op =
    selected === step.integrationId ? ops.find((o) => o.key === step.operationKey) : undefined
  const disabled = row.enabled
  const setup = (
    <Stack>
      <Field label="Integration">
        <Combobox
          disabled={disabled}
          placeholder="Choose an integration"
          value={selected}
          onValueChange={select}
          options={choices(catalog.filter((i) => (trigger ? i.triggerCount : i.actionCount)))}
        />
      </Field>
      {selected &&
        (m ? (
          <Field label={trigger ? 'Trigger' : 'Action'}>
            <Combobox
              key={selected}
              disabled={disabled}
              placeholder="Choose an operation"
              value={op?.key}
              options={ops.map((o) => ({ label: o.name, value: o.key }))}
              onValueChange={(key) => {
                const next = ops.find((o) => o.key === key)!
                if (next !== op)
                  change({
                    id: step.id,
                    integrationId: selected,
                    operationKey: key,
                    inputs: defaults(next.inputs),
                  })
              }}
            />
          </Field>
        ) : (
          <Pending error={query.error} />
        ))}
      {op && <p className="tl-muted">{op.description}</p>}
      {op &&
        m &&
        m.auth.type !== 'none' &&
        (connections.data ? (
          <Stack gap={8}>
            <Field label="Connection">
              <Select
                disabled={disabled}
                placeholder="Choose a connection"
                value={step.connectionId ?? ''}
                onChange={(e) => change({ ...step, connectionId: e.target.value || undefined })}
                options={connections.data
                  .filter((c) => c.integrationId === m.id)
                  .map((c) => ({ label: c.label, value: c.id }))}
              />
            </Field>
            {!disabled && (
              <Button
                variant="secondary"
                iconLeft={<Plus size={15} />}
                onClick={() => toggle(true)}
              >
                New connection
              </Button>
            )}
            {open && (
              <ConnectionDialog
                integrationId={m.id}
                close={() => toggle(false)}
                onSave={(c) => change({ ...step, connectionId: c.id })}
              />
            )}
          </Stack>
        ) : (
          <Pending error={connections.error} />
        ))}
      <Button
        disabled={!op}
        iconRight={<ArrowRight size={16} />}
        onClick={() => setTab('configure')}
      >
        Continue
      </Button>
    </Stack>
  )
  return (
    <Drawer
      title={trigger ? 'Trigger setup' : 'Step setup'}
      open
      onOpenChange={(v) => {
        if (!v) close()
      }}
    >
      {disabled && <Alert>Disable the workflow to edit this step.</Alert>}
      <Tabs
        value={tab}
        onValueChange={setTab}
        items={[
          { label: 'Setup', value: 'setup', content: setup },
          {
            label: 'Configure',
            value: 'configure',
            disabled: !op,
            content: m && op && <Configure {...props} m={m} op={op} next={() => setTab('test')} />,
          },
          {
            label: 'Test',
            value: 'test',
            disabled: !op,
            content: op && <TestPanel {...props} op={op} />,
          },
        ]}
      />
      {props.saveError && <Alert tone="danger">{props.saveError.message}</Alert>}
      <Inline className="tl-between">
        {!trigger && step.operationKey && !disabled && (
          <ConfirmDialog
            title="Remove step?"
            description="Check any later steps that use this output."
            confirmLabel="Remove"
            trigger={
              <Button variant="ghost" size="sm">
                Remove step
              </Button>
            }
            onConfirm={props.remove}
          />
        )}
        <Button variant="secondary" onClick={close}>
          Done
        </Button>
      </Inline>
    </Drawer>
  )
}
type Op = ActionSpec | TriggerSpec
function Configure({
  m,
  op,
  step,
  change,
  tokens,
  row,
  next,
}: Props & { m: IntegrationManifest; op: Op; next: () => void }) {
  const base = '/integrations/' + m.id + '/operations/' + op.key
  const fields = op.inputs.map((f) =>
    op.kind === 'webhook' && op.verify?.secretField === f.key
      ? { ...f, secret: true }
      : f.type === 'dynamic' && op.dynamicFields
        ? { ...f, dependsOn: op.dynamicFields.dependsOn }
        : f,
  )
  return (
    <Stack>
      {op.kind === 'webhook' && row.webhookUrl && (
        <Stack gap={8}>
          <Field label="Webhook URL">
            <TextInput value={row.webhookUrl} readOnly />
          </Field>
          <CopyButton text={row.webhookUrl}>Copy webhook URL</CopyButton>
        </Stack>
      )}
      {fields.length ? (
        <SchemaForm
          fields={fields}
          value={step.inputs}
          onChange={(inputs) => change({ ...step, inputs })}
          context={{
            mode: 'config',
            tokenCatalog: tokens,
            readOnly: row.enabled,
            loadOptions: (fieldKey, inputs, search, cursor) =>
              api(base + '/options', 'POST', {
                fieldKey,
                inputs,
                connectionId: step.connectionId,
                search,
                cursor,
              }),
            loadFields: (fieldKey, inputs) =>
              api(base + '/fields', 'POST', { fieldKey, inputs, connectionId: step.connectionId }),
          }}
        />
      ) : (
        <p className="tl-muted">No additional configuration needed.</p>
      )}
      <Button onClick={next} iconRight={<ArrowRight size={16} />}>
        Continue to test
      </Button>
    </Stack>
  )
}
type Test = {
  output?: unknown
  status?: string
  error?: { message: string }
  warnings?: string[]
  waiting?: boolean
}
function TestPanel({ row, op, step, flush, tested, output }: Props & { op: Op }) {
  const [result, set] = useState<Test>()
  const task = useTask()
  const trigger = step.id === 'trigger'
  const sample = output ?? op.sample
  function test() {
    void task.run(async () => {
      const saved = await flush()
      const path = trigger
        ? '/trigger/test' + (op.kind === 'webhook' && !saved.enabled ? '?waitMs=0' : '')
        : '/steps/' + step.id + '/test'
      const response = await api<Test>('/workflows/' + row.id + path, 'POST')
      set(response)
      if (response.output != null) tested(response.output)
    })
  }
  return (
    <Stack>
      {!trigger && op.agent?.classification !== 'read' && (
        <Alert tone="warning">Testing this step can change data in the connected service.</Alert>
      )}
      {trigger && op.kind === 'webhook' && (
        <p className="tl-muted">
          {row.enabled
            ? 'Send a request now. The test waits up to 30 seconds for an event.'
            : 'Enable the workflow to receive events. You can use the sample below to configure steps.'}
        </p>
      )}
      <Button loading={task.busy} onClick={test} iconLeft={<Play size={15} />}>
        {trigger ? 'Test trigger' : 'Test step'}
      </Button>
      {task.message}
      {result?.error && <Alert tone="danger">{result.error.message}</Alert>}
      {result?.waiting && <Alert>No event received yet.</Alert>}
      {result?.status === 'filtered' && <Alert>Filtered. Later steps will not run.</Alert>}
      {result?.warnings?.map((w, i) => (
        <Alert tone="warning" key={i}>
          {w}
        </Alert>
      ))}
      {(result?.output ?? sample) != null && (
        <>
          <h3>{result?.output != null || output != null ? 'Test output' : 'Sample output'}</h3>
          <DataInspector value={result?.output ?? sample} />
        </>
      )}
    </Stack>
  )
}
