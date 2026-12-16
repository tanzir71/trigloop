import type { FieldSpec, Values, Option } from '@trigloop/schema'
import type { Control, FieldErrors } from 'react-hook-form'
import type { ReactNode, ReactElement } from 'react'
export type TokenCatalog = { id: string; label: string; paths: string[] }[]
export type SchemaFormContext = {
  mode: 'auth' | 'config'
  readOnly?: boolean
  showErrors?: boolean
  tokenIcon?: ReactNode
  selectIcon?: ReactNode
  tokenCatalog?: TokenCatalog
  loadOptions?: (
    fieldKey: string,
    currentValues: Values,
    search?: string,
    cursor?: string,
  ) => Promise<Option[] | { items: Option[]; nextCursor?: string }>
  loadFields?: (fieldKey: string, currentValues: Values) => Promise<FieldSpec[]>
  upload?: (file: File) => Promise<{ fileId: string }>
}
export type SchemaFormProps = {
  fields: FieldSpec[]
  value: Values
  onChange?: (next: Values) => void
  onValidityChange?: (valid: boolean, errors: FieldErrors<Values>) => void
  context: SchemaFormContext
}
export type RenderProps = {
  spec: FieldSpec
  path: string
  control: Control<Values>
  ctx: SchemaFormContext
  values: Values
  value: unknown
  change: (v: unknown) => void
  id: string
}
export type FieldRenderer = (p: RenderProps) => ReactElement
