import { useState } from 'react'
import { CronExpressionParser } from 'cron-parser'
import cronstrue from 'cronstrue'
import {
  type FieldType,
  type Condition,
  type Values,
  defaults,
  secretPlaceholder,
} from '@trigloop/schema'
import {
  TextInput,
  TextArea,
  NumberInput,
  DateTimeInput,
  SecretInput,
  CodeEditor,
  Fieldset,
  RepeatableList,
  Stack,
  Switch,
  Button,
  Alert,
} from '@trigloop/ui'
import { Mapped, TokenPicker } from './tools'
import { Dynamic, Resource, Options, FileControl } from './remote'
import { ConditionBuilder } from './condition'
import { SchemaForm } from './form'
import type { FieldRenderer, RenderProps } from './types'

const catalog = (p: RenderProps) =>
  p.ctx.mode === 'config' && p.spec.mappable !== false ? p.ctx.tokenCatalog : undefined
function Text(p: RenderProps) {
  const value = String(p.value ?? '')
  const props = {
    id: p.id,
    'aria-describedby': p.id + '-help',
    placeholder: p.spec.placeholder,
    value,
  }
  return (
    <Mapped value={value} onChange={p.change} catalog={catalog(p)}>
      {p.spec.type === 'text' ? (
        <TextArea {...props} onChange={(e) => p.change(e.target.value)} />
      ) : (
        <TextInput {...props} onChange={(e) => p.change(e.target.value)} />
      )}
    </Mapped>
  )
}
function Cron(p: RenderProps) {
  let preview = ''
  try {
    const value = String(p.value)
    const cron = CronExpressionParser.parse(value, { tz: 'UTC' })
    preview =
      cronstrue.toString(value) +
      ' · ' +
      Array.from({ length: 3 }, () =>
        cron.next().toDate().toISOString().slice(0, 16).replace('T', ' '),
      ).join(' · ') +
      ' UTC'
  } catch {
    preview = 'Enter a valid five-field schedule'
  }
  return (
    <Stack gap={4}>
      <Text {...p} />
      <small>{preview}</small>
    </Stack>
  )
}
function Editor(p: RenderProps) {
  const json = p.spec.type === 'json'
  const [draft, set] = useState<string>()
  const text = draft ?? (json ? JSON.stringify(p.value, null, 2) : String(p.value ?? '')) ?? ''
  function update(s: string) {
    if (json) {
      if (/^{{[^{}]+}}$/.test(s)) {
        set(s)
        p.change(s)
        return
      }
      if (!s) {
        set(undefined)
        p.change(undefined)
        return
      }
      try {
        const data: unknown = JSON.parse(s)
        set(s)
        p.change(data)
      } catch {
        set(s)
        p.change(undefined)
      }
    } else p.change(s)
  }
  return (
    <Mapped catalog={catalog(p)} value={text} onChange={update}>
      <CodeEditor
        id={p.id}
        aria-describedby={p.id + '-help'}
        value={text}
        language={json ? 'json' : p.spec.language}
        onChange={(e) => update(e.target.value)}
      />
    </Mapped>
  )
}
function Pairs(p: RenderProps) {
  return (
    <RepeatableList
      id={p.id}
      aria-describedby={p.id + '-help'}
      items={(p.value ?? []) as { key: string; value: string }[]}
      onItemsChange={p.change}
      create={() => ({ key: '', value: '' })}
      renderRow={(item, i, update) => (
        <Stack gap={4}>
          <TextInput
            aria-label={'Key ' + (i + 1)}
            placeholder="Key"
            value={item.key}
            onChange={(e) => update({ ...item, key: e.target.value })}
          />
          <Mapped
            value={item.value}
            catalog={catalog(p)}
            onChange={(value) => update({ ...item, value })}
          >
            <TextInput
              aria-label={'Value ' + (i + 1)}
              placeholder="Value"
              value={item.value}
              onChange={(e) => update({ ...item, value: e.target.value })}
            />
          </Mapped>
        </Stack>
      )}
    />
  )
}
export const fieldRegistry: Record<FieldType, FieldRenderer> = {
  string: Text,
  text: Text,
  number: (p) => (
    <NumberInput
      id={p.id}
      aria-describedby={p.id + '-help'}
      placeholder={p.spec.placeholder}
      value={typeof p.value === 'number' ? p.value : ''}
      onChange={(e) => p.change(e.target.value === '' ? undefined : e.target.valueAsNumber)}
    />
  ),
  boolean: (p) => (
    <Switch
      id={p.id}
      aria-describedby={p.id + '-help'}
      checked={Boolean(p.value)}
      onCheckedChange={p.change}
    />
  ),
  select: Options,
  multiselect: Options,
  datetime: (p) => (
    <DateTimeInput
      id={p.id}
      aria-describedby={p.id + '-help'}
      value={String(p.value ?? '')}
      onChange={(e) => p.change(e.target.value)}
    />
  ),
  cron: Cron,
  json: Editor,
  code: Editor,
  keyValue: Pairs,
  group: (p) => (
    <Fieldset legend={p.spec.label}>
      <SchemaForm
        fields={p.spec.fields!}
        context={p.ctx}
        value={(p.value ?? {}) as Values}
        onChange={p.change}
      />
    </Fieldset>
  ),
  list: (p) => (
    <RepeatableList
      id={p.id}
      aria-describedby={p.id + '-help'}
      items={(p.value ?? []) as Values[]}
      create={() => defaults(p.spec.fields!)}
      onItemsChange={p.change}
      renderRow={(row, i, set) => (
        <SchemaForm key={i} context={p.ctx} fields={p.spec.fields!} value={row} onChange={set} />
      )}
    />
  ),
  condition: (p) => (
    <ConditionBuilder
      id={p.id}
      aria-describedby={p.id + '-help'}
      value={(p.value ?? { all: [] }) as Condition}
      onChange={p.change}
      catalog={catalog(p)}
    />
  ),
  resource: Resource,
  file: FileControl,
  dynamic: Dynamic,
}
export function ControlView(p: RenderProps) {
  const { spec: f, value, change } = p
  const choices = catalog(p)
  const [override, toggle] = useState(false)
  if (!Object.hasOwn(fieldRegistry, f.type))
    return <Alert tone="danger">Unsupported field type: {f.type}</Alert>
  if (f.secret && p.ctx.mode === 'auth') {
    const saved = secretPlaceholder.safeParse(value).success
    return (
      <SecretInput
        id={p.id}
        aria-describedby={p.id + '-help'}
        saved={saved}
        value={saved ? '' : String(value ?? '')}
        onChange={(e) => change(e.target.value)}
      />
    )
  }
  const Component = fieldRegistry[f.type]
  const mapped = typeof value === 'string' && value.includes('{{')
  const inline = ['string', 'text', 'code', 'json', 'keyValue', 'cron', 'condition'].includes(
    f.type,
  )
  if (!choices || inline) return <Component {...p} />
  if (override || mapped)
    return (
      <Stack gap={6}>
        <Text {...p} />
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            toggle(false)
            change(f.default)
          }}
        >
          Use literal value
        </Button>
      </Stack>
    )
  return (
    <Stack gap={6}>
      <Component {...p} />
      {f.type === 'boolean' ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            toggle(true)
            change('')
          }}
        >
          Use a token
        </Button>
      ) : (
        <TokenPicker catalog={choices} onPick={change} />
      )}
    </Stack>
  )
}
