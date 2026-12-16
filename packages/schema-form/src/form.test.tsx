// @vitest-environment jsdom
import { afterEach, test, expect, vi } from 'vitest'
import { useState } from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FieldTypeSchema, type FieldType, type FieldSpec, type Values } from '@trigloop/schema'
import { SchemaForm, type SchemaFormContext } from './index'
afterEach(cleanup)
const base: FieldSpec = { key: 'field', label: 'Input', type: 'string' }
const options = [{ value: 'a', label: 'Alpha' }]
const child = { ...base, key: 'inner', label: 'Nested' }
const resource = {
  modes: ['url' as const],
  urlPattern: '^https://github\\.com/(?<id>[^/]+/[^/]+)',
} as FieldSpec['resource']
const rw: Record<FieldType, [unknown, Partial<FieldSpec>?]> = {
  string: ['new'],
  text: ['long'],
  boolean: [true],
  number: [42],
  code: ['console'],
  json: [{ a: true }],
  datetime: ['2026-10-02T10:30'],
  cron: ['0 9 * * *'],
  select: ['a', { options }],
  multiselect: [['a'], { options }],
  group: [{ inner: 'nested' }, { fields: [child] }],
  list: [[{ inner: 'nested' }], { fields: [child] }],
  keyValue: [[{ key: 'k', value: 'v' }]],
  condition: [{ all: [{ field: '', op: 'eq', value: '' }] }],
  resource: [
    { mode: 'url', value: 'https://github.com/owner/name', id: 'owner/name' },
    { resource },
  ],
  dynamic: [{ inner: 'nested' }],
  file: [{ name: 'a.txt', fileId: 'id', mimeType: 'text/plain', size: 1 }],
}
function Harness({
  fields,
  initial = {},
  ctx = { mode: 'config' },
}: {
  fields: FieldSpec[]
  initial?: Values
  ctx?: SchemaFormContext
}) {
  const [value, set] = useState(initial)
  return (
    <>
      <SchemaForm value={value} onChange={set} fields={fields} context={ctx} />
      <output data-testid="state">{JSON.stringify(value)}</output>
    </>
  )
}
const state = () => JSON.parse(screen.getByTestId('state').textContent!)
const edit = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
test.each(FieldTypeSchema.options)('edits and preserves %s', async (type) => {
  const [expected, extra] = rw[type]
  render(
    <Harness
      fields={[{ ...base, ...extra, type }]}
      ctx={{
        mode: 'config',
        loadFields: async () => [child],
        upload: async () => ({ fileId: 'id' }),
      }}
    />,
  )
  switch (type) {
    case 'boolean':
      fireEvent.click(screen.getByRole('switch'))
      break
    case 'file':
      fireEvent.change(screen.getByLabelText('Input'), {
        target: { files: [new File(['x'], 'a.txt', { type: 'text/plain' })] },
      })
      break
    case 'multiselect':
      await userEvent.selectOptions(screen.getByRole('listbox'), 'a')
      break
    case 'condition':
      fireEvent.click(screen.getByText('Add condition'))
      break
    case 'list':
    case 'group':
    case 'dynamic':
      if (type === 'list') fireEvent.click(screen.getByText('Add'))
      await screen.findByLabelText('Nested')
      edit('Nested', 'nested')
      break
    case 'resource':
      edit('Input', 'https://github.com/owner/name')
      break
    case 'keyValue':
      fireEvent.click(screen.getByText('Add'))
      edit('Key 1', 'k')
      edit('Value 1', 'v')
      break
    default:
      edit('Input', type === 'json' ? JSON.stringify(expected) : String(expected))
  }
  await waitFor(() => expect(state().field).toEqual(expected))
})
test('hides and drops values and refetches dependencies', async () => {
  const load = vi.fn(async () => options)
  render(
    <Harness
      fields={[
        base,
        { ...child, visibleWhen: { field: 'field', op: 'eq', value: 'yes' } },
        {
          type: 'select',
          key: 'dependent',
          label: 'Dependent',
          dependsOn: ['field'],
          dynamicOptions: { operation: 'lookup', labelPath: 'label', valuePath: 'value' },
        },
      ]}
      initial={{ field: 'yes', inner: 'gone' }}
      ctx={{ mode: 'config', loadOptions: load }}
    />,
  )
  await waitFor(() => expect(load).toHaveBeenCalledTimes(1))
  edit('Input', 'no')
  expect(state()).toEqual({ field: 'no' })
  expect(screen.queryByLabelText('Nested')).toBeNull()
  await waitFor(() => expect(load).toHaveBeenCalledTimes(2))
})
test('auth masks and preserves stored placeholders until edited', () => {
  render(
    <Harness
      fields={[{ ...base, secret: true }]}
      ctx={{ mode: 'auth' }}
      initial={{ field: { __secret: 'set' } }}
    />,
  )
  expect((screen.getByLabelText('Input') as HTMLInputElement).type).toBe('password')
  expect(state().field).toEqual({ __secret: 'set' })
  edit('Input', 'replace')
  expect(state().field).toBe('replace')
})
test('unsupported types fail visibly', () => {
  render(<Harness fields={[{ ...base, type: 'unknown' as FieldType }]} />)
  expect(screen.getByRole('alert').textContent).toContain('Unsupported field type: unknown')
})
test('required messages are attached to the field', () => {
  render(<Harness fields={[{ ...base, required: true }]} />)
  expect(screen.getByRole('alert').textContent).toContain('Required')
})
test('inserts tokens at the cursor', async () => {
  const user = userEvent.setup()
  render(
    <Harness
      fields={[base]}
      initial={{ field: 'left right' }}
      ctx={{
        mode: 'config',
        tokenCatalog: [{ id: 'trigger', label: 'Sample', paths: ['trigger.id'] }],
      }}
    />,
  )
  const input = screen.getByLabelText('Input') as HTMLInputElement
  input.focus()
  input.setSelectionRange(5, 5)
  await user.click(screen.getByText('Insert token'))
  await user.click(await screen.findByText('trigger.id'))
  expect(state().field).toBe('left {{trigger.id}}right')
})
