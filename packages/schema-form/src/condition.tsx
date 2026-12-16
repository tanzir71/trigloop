import { ConditionOpSchema, type Condition } from '@trigloop/schema'
import { Stack, Inline, Select, RepeatableList, TextInput, Button } from '@trigloop/ui'
import { Mapped } from './tools'
import type { TokenCatalog } from './types'
const rule = (): Condition => ({ field: '', op: 'eq', value: '' })
export function ConditionBuilder({
  id,
  value,
  onChange,
  catalog,
}: {
  id?: string
  value: Condition
  onChange: (v: Condition) => void
  catalog?: TokenCatalog
}) {
  if ('field' in value)
    return (
      <Stack gap={8}>
        <Mapped
          value={value.field}
          onChange={(field) => onChange({ ...value, field })}
          catalog={catalog}
        >
          <TextInput
            id={id}
            aria-label="Condition field"
            placeholder="Choose a field"
            value={value.field}
            onChange={(e) => onChange({ ...value, field: e.target.value })}
          />
        </Mapped>
        <Select
          aria-label="Operator"
          options={ConditionOpSchema.options.map((value) => ({ value, label: value }))}
          value={value.op}
          onChange={(e) => onChange({ ...value, op: ConditionOpSchema.parse(e.target.value) })}
        />
        {!['exists', 'notExists', 'isTrue', 'isFalse'].includes(value.op) && (
          <TextInput
            aria-label="Compare with"
            value={String(value.value ?? '')}
            onChange={(e) => onChange({ ...value, value: e.target.value })}
          />
        )}
      </Stack>
    )
  const all = 'all' in value,
    items = all ? value.all : value.any
  const update = (next: Condition[]) => onChange(all ? { all: next } : { any: next })
  return (
    <Stack gap={8}>
      <Select
        id={id}
        aria-label="Match conditions"
        value={all ? 'all' : 'any'}
        options={[
          { value: 'all', label: 'All conditions' },
          { value: 'any', label: 'Any condition' },
        ]}
        onChange={(e) => onChange(e.target.value === 'all' ? { all: items } : { any: items })}
      />
      <RepeatableList
        items={items}
        onItemsChange={update}
        create={rule}
        addLabel="Add condition"
        renderRow={(row, i, set) => (
          <ConditionBuilder key={i} value={row} onChange={set} catalog={catalog} />
        )}
      />
      <Inline>
        <Button variant="ghost" size="sm" onClick={() => update([...items, { all: [rule()] }])}>
          Add group
        </Button>
      </Inline>
    </Stack>
  )
}
