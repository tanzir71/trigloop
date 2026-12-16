import type { z } from 'zod'
import { parseTemplate } from '@trigloop/templating'
import type { IntegrationManifest, OperationBase } from './manifest'
import { FieldRefSchema, type Condition, type FieldSpec } from './fields'
import { fieldSchema, type Values } from './values'
type Path = (number | string)[]
const object = (v: unknown): v is Values => !!v && typeof v === 'object' && !Array.isArray(v)

// Only expand field positions. Samples, JSON bodies and output schemas can contain literal $ref keys.
export function inlineFields(raw: unknown, ctx: z.RefinementCtx) {
  if (!object(raw)) return raw
  const data = structuredClone(raw)
  const defs =
    object(data.definitions) && object(data.definitions.fields) ? data.definitions.fields : {}
  let count = 0
  function inline(v: unknown, path: Path, seen: string[] = []): unknown {
    if (!object(v)) return v
    let field = v
    if ('$ref' in v) {
      const ref = FieldRefSchema.safeParse(v)
      const name = ref.success ? ref.data.$ref.split('/').pop()! : ''
      if (!name || !Object.hasOwn(defs, name) || seen.includes(name) || ++count > 4096) {
        ctx.addIssue({
          code: 'custom',
          path: [...path, '$ref'],
          message: seen.includes(name) ? 'Circular field reference' : 'Invalid field reference',
        })
        return v
      }
      const base = inline(defs[name], [...path], seen.concat(name))
      if (!object(base)) return base
      const { $ref: _ref, ...overrides } = v
      field = { ...base, ...overrides }
    }
    if (Array.isArray(field.fields))
      return {
        ...field,
        fields: field.fields.map((child, i) => inline(child, [...path, 'fields', i], seen)),
      }
    return field
  }
  function expand(obj: unknown, prop: string, path: Path) {
    if (object(obj) && Array.isArray(obj[prop]))
      obj[prop] = obj[prop].map((v, i) => inline(v, [...path, prop, i]))
  }
  expand(data.auth, 'fields', ['auth'])
  for (const section of ['triggers', 'actions']) {
    const ops = data[section]
    if (Array.isArray(ops)) ops.forEach((op, i) => expand(op, 'inputs', [section, i]))
  }
  if (object(data.definitions) && data.definitions.fields)
    data.definitions.fields = Object.fromEntries(
      Object.entries(defs).map(([k, v]) => [k, inline(v, ['definitions', 'fields', k], [k])]),
    )
  return data
}

export function validateManifest(m: IntegrationManifest, ctx: z.RefinementCtx) {
  const fail = (path: Path, message: string) => ctx.addIssue({ code: 'custom', path, message })
  function templates(value: unknown, path: Path) {
    if (typeof value === 'string' && value.includes('{{')) {
      try {
        for (const t of parseTemplate(value)) {
          if (
            path[0] === 'triggers' &&
            path[2] === 'subscribe' &&
            typeof t !== 'string' &&
            !['inputs', 'connection', 'webhook'].includes(t.segments[0])
          )
            fail(path, 'Forbidden subscription template root')
        }
      } catch {
        fail(path, 'Invalid template')
      }
    } else if (value && typeof value === 'object') {
      for (const [key, v] of Object.entries(value)) templates(v, [...path, key])
    }
  }
  templates(m, [])
  const checkAction = (key: string, path: Path) => {
    if (!m.actions.some((a) => a.key === key)) fail(path, 'Unknown action')
  }
  function checkFields(fields: FieldSpec[], path: Path, op?: OperationBase, definition = false) {
    const seen = new Set<string>()
    const sibling = (k: string, p: Path) => {
      if (!definition && !fields.some((f) => f.key === k)) fail(p, 'Unknown sibling field')
    }
    function condition(c: Condition, p: Path) {
      if ('field' in c) sibling(c.field, [...p, 'field'])
      else if ('all' in c) c.all.forEach((v, i) => condition(v, [...p, 'all', i]))
      else c.any.forEach((v, i) => condition(v, [...p, 'any', i]))
    }
    fields.forEach((f, i) => {
      const p = [...path, definition ? Object.keys(m.definitions?.fields ?? {})[i] : i]
      if (!definition && seen.has(f.key)) fail([...p, 'key'], 'Duplicate field key')
      seen.add(f.key)
      if (f.visibleWhen) condition(f.visibleWhen, [...p, 'visibleWhen'])
      f.dependsOn?.forEach((k, j) => sibling(k, [...p, 'dependsOn', j]))
      if (f.dynamicOptions)
        checkAction(f.dynamicOptions.operation, [...p, 'dynamicOptions', 'operation'])
      if (['select', 'multiselect'].includes(f.type) && !!f.options === !!f.dynamicOptions)
        fail(p, 'Provide exactly one options source')
      if (['list', 'group'].includes(f.type)) {
        if (!f.fields?.length) fail([...p, 'fields'], 'Nested fields required')
        else checkFields(f.fields, [...p, 'fields'], op)
      } else if (f.fields) fail([...p, 'fields'], 'Unexpected nested fields')
      if (f.secret && path[0] !== 'auth' && !definition)
        fail([...p, 'secret'], 'Secrets are restricted to auth')
      if (f.type === 'resource') {
        const r = f.resource
        if (!r) fail([...p, 'resource'], 'Resource configuration required')
        else
          for (const mode of r.modes) {
            if (mode === 'list') {
              if (!r.list) fail([...p, 'resource', 'list'], 'List operation required')
              else checkAction(r.list.operation, [...p, 'resource', 'list', 'operation'])
            }
            if (mode === 'url' && !r.urlPattern?.includes('(?<id>'))
              fail([...p, 'resource', 'urlPattern'], 'Named id group required')
            if (mode === 'id' && !r.idPattern)
              fail([...p, 'resource', 'idPattern'], 'ID pattern required')
          }
      }
      if (!definition && f.type === 'dynamic' && !op?.dynamicFields)
        fail(p, 'Missing dynamicFields')
      try {
        for (const pattern of [
          f.validation?.pattern,
          f.resource?.urlPattern,
          f.resource?.idPattern,
        ])
          if (pattern) new RegExp(pattern)
        if (
          f.default !== undefined &&
          !fieldSchema(f, { allowTemplates: false }).safeParse(f.default).success
        )
          fail([...p, 'default'], 'Invalid default value')
      } catch {
        fail(p, 'Invalid regular expression')
      }
    })
  }
  if ('fields' in m.auth && m.auth.fields) checkFields(m.auth.fields, ['auth', 'fields'])
  if (m.definitions?.fields)
    checkFields(Object.values(m.definitions.fields), ['definitions', 'fields'], undefined, true)
  const keys = new Set<string>()
  for (const section of ['triggers', 'actions'] as const) {
    m[section].forEach((op, i) => {
      const path = [section, i]
      if (keys.has(op.key)) fail([...path, 'key'], 'Duplicate operation key')
      keys.add(op.key)
      checkFields(op.inputs, [...path, 'inputs'], op)
      if (op.dynamicFields) {
        checkAction(op.dynamicFields.operation, [...path, 'dynamicFields', 'operation'])
        op.dynamicFields.dependsOn.forEach((k, j) => {
          if (!op.inputs.some((f) => f.key === k))
            fail([...path, 'dynamicFields', 'dependsOn', j], 'Unknown sibling field')
        })
      }
      if (op.kind === 'schedule' && !op.inputs.some((f) => f.type === 'cron'))
        fail([...path, 'inputs'], 'Schedule requires a cron field')
      if (section === 'actions' && !op.hidden && !op.agent)
        fail([...path, 'agent'], 'Agent classification required')
      if (op.kind === 'http') {
        if (op.operation.method === 'DELETE' && op.agent?.classification !== 'destructive')
          fail([...path, 'agent', 'classification'], 'DELETE must be destructive')
        if (op.operation.method === 'GET' && op.hidden && !op.agent)
          op.agent = { classification: 'read' }
      }
    })
  }
  if (m.provenance && m.provenance.source !== 'handwritten') {
    for (const key of ['license', 'url'] as const)
      if (!m.provenance[key]) fail(['provenance', key], 'Required for generated manifests')
  }
}
export function issues(error: z.ZodError) {
  return error.issues.map(({ path, message }) => ({
    pointer: '/' + path.map((k) => String(k).replaceAll('~', '~0').replaceAll('/', '~1')).join('/'),
    message,
  }))
}
