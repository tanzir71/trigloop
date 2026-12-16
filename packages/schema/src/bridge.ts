import { type FieldSpec, FieldSpecSchema } from './fields'
import type { ActionSpec, IntegrationManifest, JsonSchemaLite } from './manifest'
import type { Values } from './values'
function property(f: FieldSpec): JsonSchemaLite {
  const options = f.options?.map((o) => o.value)
  const string = { type: 'string', ...(options ? { enum: options } : {}) }
  switch (f.type) {
    case 'group':
      return fieldSpecToJsonSchema(f.fields ?? [])
    case 'list':
      return { type: 'array', items: fieldSpecToJsonSchema(f.fields ?? []) }
    case 'multiselect':
      return { type: 'array', items: string }
    case 'keyValue':
      return {
        type: 'array',
        items: {
          type: 'object',
          properties: { key: { type: 'string' }, value: {} },
          required: ['key', 'value'],
        },
      }
    case 'dynamic':
    case 'condition':
      return { type: 'object' }
    case 'resource':
      return {
        type: 'object',
        properties: {
          mode: { enum: f.resource?.modes },
          id: { type: 'string' },
          value: { type: 'string' },
        },
        required: ['mode', 'id', 'value'],
      }
    case 'file':
      return { type: 'object', properties: { fileId: { type: 'string' } }, required: ['fileId'] }
    case 'json':
      return {}
    case 'number':
    case 'boolean':
      return { type: f.type }
    case 'datetime':
      return { type: 'string', format: 'date-time' }
    default:
      return string
  }
}
export function fieldSpecToJsonSchema(fields: FieldSpec[]): JsonSchemaLite {
  return {
    type: 'object',
    properties: Object.fromEntries(
      fields.map((f) => {
        const schema = property(f)
        const { min, max, pattern } = f.validation ?? {}
        if (min !== undefined)
          schema[
            schema.type === 'number'
              ? 'minimum'
              : schema.type === 'array'
                ? 'minItems'
                : 'minLength'
          ] = min
        if (max !== undefined)
          schema[
            schema.type === 'number'
              ? 'maximum'
              : schema.type === 'array'
                ? 'maxItems'
                : 'maxLength'
          ] = max
        if (pattern) schema.pattern = pattern
        return [
          f.key,
          {
            ...schema,
            title: f.label,
            description: f.helpText,
            default: f.default,
            'x-trigloop-field': f,
          },
        ]
      }),
    ),
    required: fields.filter((f) => f.required).map((f) => f.key),
    additionalProperties: false,
  }
}
export function jsonSchemaToFieldSpec(schema: JsonSchemaLite): FieldSpec[] {
  const required = Array.isArray(schema.required) ? schema.required : []
  return Object.entries((schema.properties ?? {}) as Record<string, Values>).map(([key, s]) => {
    if (s['x-trigloop-field']) return FieldSpecSchema.parse(s['x-trigloop-field'])
    const items = s.items as Values | undefined
    const sub = s.type === 'array' ? items : s
    const options = sub?.enum
    const type = Array.isArray(options)
      ? s.type === 'array'
        ? 'multiselect'
        : 'select'
      : sub?.properties
        ? s.type === 'array'
          ? 'list'
          : 'group'
        : s.type === 'integer'
          ? 'number'
          : s.format === 'date-time'
            ? 'datetime'
            : ['string', 'number', 'boolean'].includes(String(s.type))
              ? s.type
              : 'json'
    return FieldSpecSchema.parse({
      key,
      label: s.title ?? key,
      helpText: s.description,
      type,
      required: required.includes(key),
      ...(s.default !== undefined ? { default: s.default } : {}),
      validation: {
        min: s.minimum ?? s.minLength ?? s.minItems,
        max: s.maximum ?? s.maxLength ?? s.maxItems,
        pattern: s.pattern,
      },
      ...(Array.isArray(options)
        ? { options: options.map((value) => ({ value: String(value), label: String(value) })) }
        : {}),
      ...(sub?.properties ? { fields: jsonSchemaToFieldSpec(sub) } : {}),
    })
  })
}
export function operationToMcpTool(m: IntegrationManifest, op: ActionSpec) {
  return {
    name: m.id + '__' + op.key,
    description: op.agent?.description ?? op.description,
    inputSchema: fieldSpecToJsonSchema(op.inputs),
    annotations: {
      readOnlyHint: op.agent?.classification === 'read',
      destructiveHint: op.agent?.classification === 'destructive',
      idempotentHint: op.agent?.idempotent ?? false,
    },
  }
}
