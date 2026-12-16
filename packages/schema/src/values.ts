import { z } from 'zod'
import { CronExpressionParser } from 'cron-parser'
import { parseTemplate } from '@trigloop/templating'
import { ConditionSchema, evaluate, type FieldSpec } from './fields'

export type Values = Record<string, unknown>
type Options = { allowTemplates: boolean; partial?: boolean }
export const secretPlaceholder = z.object({ __secret: z.literal('set') }).strict()
function resourceValue(field: FieldSpec) {
  return z
    .object({
      mode: z.enum(['list', 'url', 'id']),
      value: z.string().min(1),
      id: z.string().min(1),
    })
    .refine(({ mode, value, id }) => {
      const spec = field.resource
      if (!spec) return false
      if (!spec.modes.includes(mode)) return false
      if (mode === 'url') return new RegExp(spec.urlPattern!).exec(value)?.groups?.id === id
      return (
        value === id && (mode !== 'id' || !spec.idPattern || new RegExp(spec.idPattern).test(id))
      )
    }, 'Invalid resource identifier')
}
function shape(f: FieldSpec, opts: Options): z.ZodTypeAny {
  const option = z
    .string()
    .refine((v) => !f.options || f.options.some((o) => o.value === v), 'Unknown option')
  switch (f.type) {
    case 'number':
      return z.number().finite()
    case 'boolean':
      return z.boolean()
    case 'datetime':
      return z.string().refine((v) => Number.isFinite(Date.parse(v)), 'Invalid date')
    case 'cron':
      return z.string().refine((v) => {
        try {
          CronExpressionParser.parse(v)
          return v.trim().split(/\s+/).length >= 5
        } catch {
          return false
        }
      }, 'Invalid cron schedule')
    case 'json':
      return z.unknown().refine((v) => v !== undefined, 'Required')
    case 'keyValue':
      return z.array(z.object({ key: z.string().min(1), value: z.unknown() }))
    case 'group':
      return buildZodFromFields(f.fields ?? [], opts)
    case 'list':
      return z.array(buildZodFromFields(f.fields ?? [], opts))
    case 'select':
      return option
    case 'multiselect':
      return z.array(option)
    case 'condition':
      return ConditionSchema
    case 'resource':
      return resourceValue(f)
    case 'dynamic':
      return z.record(z.unknown())
    case 'file':
      return z.object({
        fileId: z.string().min(1),
        name: z.string().optional(),
        mimeType: z.string().optional(),
        size: z
          .number()
          .nonnegative()
          .max(f.maxBytes ?? 10485760)
          .optional(),
      })
    default:
      return z.string()
  }
}
export function fieldSchema(f: FieldSpec, opts: Options) {
  const { min, max, pattern, patternMessage } = f.validation ?? {}
  let s: z.ZodTypeAny = shape(f, opts).superRefine((value, ctx) => {
    const size =
      typeof value === 'number'
        ? value
        : typeof value === 'string' || Array.isArray(value)
          ? value.length
          : undefined
    const error = (message: string) => ctx.addIssue({ code: 'custom', message })
    if (f.required && (value === '' || value == null)) error('Required')
    if (size !== undefined && min !== undefined && size < min) error('Minimum ' + min)
    if (size !== undefined && max !== undefined && size > max) error('Maximum ' + max)
    if (pattern && typeof value === 'string' && !new RegExp(pattern).test(value))
      error(patternMessage ?? 'Invalid format')
  })
  if (opts.allowTemplates) {
    const mapped = (v: unknown) => typeof v === 'string' && v.includes('{{')
    const concrete = s
    s = z.unknown().transform((v, ctx) => {
      if (mapped(v)) {
        try {
          parseTemplate(String(v))
          if (f.mappable === false) throw Error()
          return v
        } catch {
          ctx.addIssue({ code: 'custom', message: 'Invalid or disallowed template' })
          return z.NEVER
        }
      }
      const parsed = concrete.safeParse(v)
      if (parsed.success) return parsed.data
      for (const issue of parsed.error.issues) ctx.addIssue(issue)
      return z.NEVER
    })
  }
  if (!f.required || opts.partial) s = s.optional()
  if (f.default !== undefined) s = s.default(f.default)
  return s
}
export function buildZodFromFields(
  fields: FieldSpec[],
  opts: Options,
): z.ZodObject<Record<string, z.ZodTypeAny>> {
  return z.object(Object.fromEntries(fields.map((f) => [f.key, fieldSchema(f, opts)])))
}
export function activeFields(fields: FieldSpec[], values: Values) {
  const merged = { ...Object.fromEntries(fields.map((f) => [f.key, f.default])), ...values }
  return fields.filter((f) => !f.visibleWhen || evaluate(f.visibleWhen, merged))
}
export function defaults(fields: FieldSpec[], values: Values = {}): Values {
  return Object.fromEntries(
    activeFields(fields, values).flatMap((f) => {
      const v = values[f.key] ?? f.default
      return v === undefined ? [] : [[f.key, v]]
    }),
  )
}
