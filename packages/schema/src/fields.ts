import { z } from 'zod'
import { safeKey } from '@trigloop/templating'
export const key = z
  .string()
  .regex(/^[a-zA-Z_]\w*$/)
  .refine((k) => {
    try {
      safeKey(k)
      return true
    } catch {
      return false
    }
  }, 'Unsafe key')
export const ConditionOpSchema = z.enum([
  'eq',
  'neq',
  'contains',
  'notContains',
  'startsWith',
  'endsWith',
  'gt',
  'gte',
  'lt',
  'lte',
  'exists',
  'notExists',
  'isTrue',
  'isFalse',
  'matches',
])
export type ConditionOp = z.infer<typeof ConditionOpSchema>
const leaf = z.object({ field: z.string(), op: ConditionOpSchema, value: z.unknown().optional() })
type Tree = z.infer<typeof leaf> | { all: Tree[] } | { any: Tree[] }
export const ConditionSchema: z.ZodType<Tree> = z.lazy(() =>
  z.union([
    leaf,
    z.object({ all: z.array(ConditionSchema) }),
    z.object({ any: z.array(ConditionSchema) }),
  ]),
)
export type Condition = z.infer<typeof ConditionSchema>
export const OptionSchema = z.object({
  value: z.string(),
  label: z.string(),
  description: z.string().optional(),
})
export type Option = z.infer<typeof OptionSchema>
export const DynamicOptionsSchema = z.object({
  operation: key,
  itemsPath: z.string().optional(),
  valuePath: z.string(),
  labelPath: z.string(),
  searchable: z.boolean().optional(),
  nextCursorPath: z.string().optional(),
  descriptionPath: z.string().optional(),
})
export const DynamicFieldsSchema = z.object({
  operation: key,
  itemsPath: z.string().optional(),
  format: z.enum(['fieldSpec', 'jsonSchema']),
  dependsOn: z.array(key),
})
export const ResourceSpecSchema = z.object({
  modes: z.array(z.enum(['list', 'url', 'id'])).nonempty(),
  list: DynamicOptionsSchema.optional(),
  urlPattern: z.string().optional(),
  idPattern: z.string().optional(),
})
export type DynamicOptions = z.infer<typeof DynamicOptionsSchema>
export type DynamicFields = z.infer<typeof DynamicFieldsSchema>
export type ResourceSpec = z.infer<typeof ResourceSpecSchema>
export const FieldTypeSchema = z.enum([
  'string',
  'text',
  'number',
  'boolean',
  'select',
  'multiselect',
  'datetime',
  'cron',
  'json',
  'code',
  'keyValue',
  'group',
  'list',
  'condition',
  'resource',
  'file',
  'dynamic',
])
export type FieldType = z.infer<typeof FieldTypeSchema>
const shape = z.object({
  key,
  label: z.string().min(1),
  type: FieldTypeSchema,
  required: z.boolean().optional(),
  helpText: z.string().optional(),
  placeholder: z.string().optional(),
  default: z.unknown().optional(),
  secret: z.boolean().optional(),
  mappable: z.boolean().optional(),
  options: z.array(OptionSchema).optional(),
  dynamicOptions: DynamicOptionsSchema.optional(),
  dependsOn: z.array(key).optional(),
  visibleWhen: ConditionSchema.optional(),
  validation: z
    .object({
      min: z.number().optional(),
      max: z.number().optional(),
      pattern: z.string().optional(),
      patternMessage: z.string().optional(),
    })
    .optional(),
  language: z.enum(['json', 'text', 'html', 'markdown']).optional(),
  resource: ResourceSpecSchema.optional(),
  accept: z.array(z.string()).optional(),
  maxBytes: z.number().int().positive().optional(),
})
type NestedField = z.infer<typeof shape> & { fields?: NestedField[] }
export const FieldSpecSchema: z.ZodType<NestedField> = shape.extend({
  fields: z.lazy(() => z.array(FieldSpecSchema)).optional(),
})
export type FieldSpec = z.infer<typeof FieldSpecSchema>
export const FieldRefSchema = z
  .object({ $ref: z.string().regex(/^#\/definitions\/fields\/[^/]+$/) })
  .passthrough()

export function compare(value: unknown, op: ConditionOp, expected?: unknown): boolean {
  switch (op) {
    case 'eq':
      return value === expected
    case 'neq':
      return value !== expected
    case 'contains':
      return Array.isArray(value)
        ? value.includes(expected)
        : String(value).includes(String(expected))
    case 'notContains':
      return !compare(value, 'contains', expected)
    case 'startsWith':
      return String(value).startsWith(String(expected))
    case 'endsWith':
      return String(value).endsWith(String(expected))
    case 'gt':
      return Number(value) > Number(expected)
    case 'gte':
      return Number(value) >= Number(expected)
    case 'lt':
      return Number(value) < Number(expected)
    case 'lte':
      return Number(value) <= Number(expected)
    case 'exists':
      return value != null
    case 'notExists':
      return value == null
    case 'isTrue':
      return value === true
    case 'isFalse':
      return value === false
    case 'matches':
      try {
        return new RegExp(String(expected)).test(String(value))
      } catch {
        return false
      }
  }
}
export function evaluate(c: Condition, values?: Record<string, unknown>): boolean {
  if ('any' in c) return c.any.some((x) => evaluate(x, values))
  if ('all' in c) return c.all.every((x) => evaluate(x, values))
  return compare(values ? values[c.field] : c.field, c.op, c.value)
}
