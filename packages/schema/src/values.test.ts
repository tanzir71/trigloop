import { expect, test } from 'vitest'
import { buildZodFromFields, FieldTypeSchema, type FieldSpec, type FieldType } from './index'
const base: FieldSpec = { key: 'v', label: 'Value', type: 'string', required: true }
const row = { v: 'x' }
const variants: Record<FieldType, [unknown, unknown, Partial<FieldSpec>?]> = {
  string: ['ok', false],
  number: [12, 'x'],
  text: ['text', {}],
  code: ['code', false],
  json: [{}, undefined],
  boolean: [false, 'yes'],
  select: ['x', 'y', { options: [{ value: 'x', label: 'X' }] }],
  multiselect: [['x'], true],
  datetime: ['2025-12-01', 'oops'],
  cron: ['* * * * *', 'bad'],
  keyValue: [[{ key: 'x', value: 1 }], ['no']],
  group: [row, {}, { fields: [base] }],
  list: [[row], [{}], { fields: [base] }],
  condition: [{ any: [] }, false],
  resource: [
    { mode: 'id', value: 'a', id: 'a' },
    false,
    { resource: { modes: ['id'], idPattern: '^[a-z]+$' } },
  ],
  file: [{ fileId: 'id' }, 'file'],
  dynamic: [row, 1],
}
test.each(FieldTypeSchema.options)('validates %s with and without tokens', (type) => {
  const [v, invalid, extra] = variants[type]
  const f = { ...base, type, ...extra, visibleWhen: { field: 'other', op: 'exists' as const } }
  const schema = buildZodFromFields([f], { allowTemplates: false })
  expect(schema.parse({ v })).toEqual({ v })
  expect(schema.safeParse({ v: invalid }).success).toBe(false)
  expect(schema.safeParse({}).success).toBe(false)
  expect(
    buildZodFromFields([{ ...f, required: false }], { allowTemplates: false }).parse({}),
  ).toEqual({})
  expect(
    buildZodFromFields([f], { allowTemplates: true }).safeParse({ v: '{{trigger.x}}' }).success,
  ).toBe(true)
})
test('validates concrete values, malformed tokens and nonmappable inputs', () => {
  const field = { ...base, validation: { pattern: '^a', min: 2, max: 4 } }
  const config = buildZodFromFields([field], { allowTemplates: true })
  expect(config.parse({ v: '{{trigger.data}}' })).toBeDefined()
  for (const v of ['{{x()}}', 'a', 'abbba', 'ba'])
    expect(config.safeParse({ v }).success).toBe(false)
  expect(
    buildZodFromFields([{ ...base, mappable: false }], { allowTemplates: true }).safeParse({
      v: '{{x}}',
    }).success,
  ).toBe(false)
})
