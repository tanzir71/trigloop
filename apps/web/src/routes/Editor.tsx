import { Plus, ChevronRight, ArrowUp, ArrowDown, Activity, Zap, Pencil, Check } from 'lucide-react'
import {
  Button,
  PageHeader,
  Stack,
  Inline,
  TextInput,
  Stepper,
  Switch,
  Alert,
  IconButton,
  IntegrationIcon,
  StepCard,
  CopyButton,
} from '@trigloop/ui'
import { api, icon, useData, useCatalog, go, type Workflow, type Summary } from '../api'
import { Pending } from '../shared'
import { useBuilder } from '../editor/useBuilder'
import { StepDrawer } from '../editor/StepDrawer'

export function Editor({ id }: { id: string }) {
  const data = useData<Workflow>('/workflows/' + id),
    list = useCatalog()
  if (!data.data || !list.data)
    return (
      <Pending
        error={data.error ?? list.error}
        retry={() => {
          void data.refetch()
          void list.refetch()
        }}
      />
    )
  return <Builder key={id} initial={data.data} catalog={list.data} />
}
function Builder({ initial, catalog }: { initial: Workflow; catalog: Summary[] }) {
  const {
    draft,
    row,
    change,
    flush,
    task,
    def,
    trigger,
    steps,
    selected,
    select,
    editing,
    rename,
    outputs,
    record,
    all,
    registry,
    step,
    tokens,
    update,
    move,
    add,
  } = useBuilder(initial)
  const link = '/workflows/' + row.id
  return (
    <Stack gap={24}>
      <Inline className="tl-between">
        <a href="/workflows">← Workflows</a>
        <Inline>
          <small role="status">{draft.status}</small>
          <Button
            size="sm"
            variant="secondary"
            iconLeft={<Activity size={14} />}
            onClick={() =>
              task.run(async () => {
                await flush()
                go(link + '/runs')
              })
            }
          >
            Run history
          </Button>
        </Inline>
      </Inline>
      <PageHeader
        title={
          editing ? (
            <Inline>
              <TextInput
                autoFocus
                aria-label="Workflow name"
                value={row.name}
                onChange={(e) => change({ name: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') rename(false)
                }}
              />
              <IconButton label="Finish renaming" onClick={() => rename(false)}>
                <Check size={18} />
              </IconButton>
            </Inline>
          ) : (
            <Inline>
              {row.name}
              {!row.enabled && (
                <IconButton label="Rename workflow" onClick={() => rename(true)}>
                  <Pencil size={15} />
                </IconButton>
              )}
            </Inline>
          )
        }
        actions={
          <Inline>
            <span>{row.enabled ? 'Enabled' : 'Disabled'}</span>
            <Switch
              aria-label="Enable workflow"
              disabled={task.busy}
              checked={row.enabled}
              onCheckedChange={(on) =>
                task.run(async () => {
                  await flush()
                  const next = await api<Workflow>(link + (on ? '/enable' : '/disable'), 'POST')
                  draft.replace(next)
                  rename(false)
                })
              }
            />
          </Inline>
        }
      />
      {task.message}
      {draft.error && (
        <Alert tone="danger">
          <Inline className="tl-between">
            {draft.error.message}
            <Button variant="secondary" size="sm" onClick={() => task.run(flush)}>
              Retry save
            </Button>
          </Inline>
        </Alert>
      )}
      {registry.error && <Alert tone="danger">{registry.error.message}</Alert>}
      <Stack className="workflow-board">
        <Stepper>
          {all.map((s, i) => {
            const m =
              registry.map.get(s.integrationId) ?? catalog.find((c) => c.id === s.integrationId)
            const op = registry.getOperation(s.integrationId, s.operationKey)
            return (
              <StepCard
                key={s.id}
                className="workflow-step"
                icon={m ? <IntegrationIcon {...icon(m)} /> : <Zap size={20} />}
                detail={(i ? 'Step ' + i : 'Trigger') + (m ? ' · ' + m.name : '')}
                heading={s.name ?? op?.name ?? (i ? s.operationKey : 'Choose a trigger')}
              >
                <Inline className="step-tools">
                  {i > 0 && !row.enabled && steps.length > 1 && (
                    <>
                      <IconButton
                        size="sm"
                        label="Move up"
                        disabled={i === 1}
                        onClick={() => move(i - 1, -1)}
                      >
                        <ArrowUp size={15} />
                      </IconButton>
                      <IconButton
                        size="sm"
                        label="Move down"
                        disabled={i === steps.length}
                        onClick={() => move(i - 1, 1)}
                      >
                        <ArrowDown size={15} />
                      </IconButton>
                    </>
                  )}
                  <Button
                    variant={m ? 'ghost' : 'primary'}
                    size="sm"
                    iconRight={<ChevronRight size={15} />}
                    onClick={() => select(s.id)}
                  >
                    {row.enabled ? 'View' : m ? 'Edit' : 'Set up'}
                  </Button>
                </Inline>
              </StepCard>
            )
          })}
          {!row.enabled && trigger && (
            <Button variant="secondary" iconLeft={<Plus size={16} />} onClick={add}>
              Add step
            </Button>
          )}
        </Stepper>
        {row.webhookUrl && (
          <Inline className="hook-copy">
            <CopyButton text={row.webhookUrl}>Copy webhook URL</CopyButton>
          </Inline>
        )}
      </Stack>
      {selected && (
        <StepDrawer
          key={selected}
          row={row}
          step={step}
          catalog={catalog}
          tokens={tokens}
          output={outputs[selected]}
          change={update}
          close={() => select('')}
          remove={() => {
            change({ definition: { ...def, steps: steps.filter((s) => s.id !== selected) } })
            record({})
            select('')
          }}
          flush={flush}
          saveError={draft.error}
          tested={(v) => record((prev) => ({ ...prev, [selected]: v }))}
        />
      )}
    </Stack>
  )
}
