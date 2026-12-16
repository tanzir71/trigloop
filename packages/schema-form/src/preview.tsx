import type { ReactNode } from 'react'
import type { FieldSpec, Values } from '@trigloop/schema'
import { activeFields } from '@trigloop/schema'
import { Stack, PreviewField } from '@trigloop/ui'

export type SchemaFormContext = {
  mode: 'auth' | 'config'
  readOnly?: boolean
  tokenIcon?: ReactNode
  selectIcon?: ReactNode
}
export type SchemaFormProps = {
  fields: FieldSpec[]
  value: Values
  context: SchemaFormContext
  onChange?: (next: Values) => void
}
export function SchemaForm({ fields, value, context }: SchemaFormProps) {
  return (
    <Stack>
      {activeFields(fields, value).map((f) => {
        const data = value[f.key] ?? f.default
        const label = f.options?.find((o) => o.value === data)?.label
        return (
          <PreviewField key={f.key} label={f.label} required={f.required} helpText={f.helpText}>
            {f.secret ? (
              '••••••••'
            ) : typeof data === 'string' && data.startsWith('{{') ? (
              <code>
                {context.tokenIcon}
                {data.slice(2, -2).trim()}
              </code>
            ) : Array.isArray(data) ? (
              <>
                {data.map((row, i) => (
                  <span key={i}>{String(f.fields ? row[f.fields[0].key] : row)}</span>
                ))}
                <em>+ Add</em>
              </>
            ) : f.type === 'select' ? (
              <>
                {label ?? String(data ?? f.placeholder ?? '')}
                {context.selectIcon}
              </>
            ) : (
              String(data ?? f.placeholder ?? '')
            )}
          </PreviewField>
        )
      })}
    </Stack>
  )
}
