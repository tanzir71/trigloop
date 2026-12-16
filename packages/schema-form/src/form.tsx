import { useEffect, useId, useRef } from 'react'
import { useForm, useController, type Control, type FieldErrors } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  activeFields,
  defaults,
  buildZodFromFields,
  secretPlaceholder,
  type Values,
  type FieldSpec,
} from '@trigloop/schema'
import { Stack, Field } from '@trigloop/ui'
import { ReadOnlyForm } from './preview'
import { HelpText } from './tools'
import { ControlView } from './registry'
import type { SchemaFormProps, SchemaFormContext } from './types'

function Entry({
  control,
  spec,
  values,
  change,
  ctx,
  error,
}: {
  control: Control<Values>
  spec: FieldSpec
  values: Values
  change: (v: unknown) => void
  ctx: SchemaFormContext
  error?: string
}) {
  const id = useId()
  const { field } = useController({ name: spec.key, control })
  return (
    <Field
      id={id}
      label={spec.label}
      required={spec.required}
      helpText={spec.helpText && <HelpText text={spec.helpText} />}
      error={error}
    >
      <ControlView
        id={id}
        spec={spec}
        path={spec.key}
        control={control}
        ctx={ctx}
        values={values}
        value={values[spec.key]}
        change={(v) => {
          field.onChange(v)
          change(v)
        }}
      />
    </Field>
  )
}
function Editable({ fields, value, context: ctx, onChange, onValidityChange }: SchemaFormProps) {
  const values = defaults(fields, value)
  const visible = activeFields(fields, values)
  const check = visible.filter(
    (f) => !(f.secret && secretPlaceholder.safeParse(values[f.key]).success),
  )
  const schema = buildZodFromFields(check, { allowTemplates: ctx.mode === 'config' })
  const { control } = useForm<Values>({
    values,
    resolver: zodResolver(schema),
    mode: 'onChange',
    shouldUnregister: true,
  })
  const validation = schema.safeParse(values)
  const errors: FieldErrors<Values> = {}
  if (!validation.success)
    for (const issue of validation.error.issues)
      errors[issue.path[0]] ??= { type: issue.code, message: issue.message }
  const state = JSON.stringify(errors),
    output = JSON.stringify(values),
    input = JSON.stringify(value)
  const callbacks = useRef({ onChange, onValidityChange, errors, values })
  callbacks.current = { onChange, onValidityChange, errors, values }
  useEffect(() => {
    callbacks.current.onValidityChange?.(state === '{}', callbacks.current.errors)
  }, [state])
  useEffect(() => {
    if (input !== output) callbacks.current.onChange?.(callbacks.current.values)
  }, [input, output])
  return (
    <Stack>
      {visible.map((spec) => (
        <Entry
          key={spec.key}
          spec={spec}
          control={control}
          ctx={ctx}
          values={values}
          error={
            ctx.showErrors === false ? undefined : (errors[spec.key]?.message as string | undefined)
          }
          change={(v) => onChange?.(defaults(fields, { ...values, [spec.key]: v }))}
        />
      ))}
    </Stack>
  )
}
export function SchemaForm(props: SchemaFormProps) {
  return props.context.readOnly ? <ReadOnlyForm {...props} /> : <Editable {...props} />
}
