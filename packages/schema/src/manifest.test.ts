import { test, expect } from 'vitest'
import { IntegrationRegistry } from './registry'
import {
  IntegrationManifestSchema,
  ManifestShape,
  issues,
  fieldSpecToJsonSchema,
  jsonSchemaToFieldSpec,
  operationToMcpTool,
  manifestJsonSchema,
} from './index'
import { getPath } from '@trigloop/templating'
import seed from '../../../integrations/github/manifest.json'
const registry = IntegrationRegistry.loadFromDir('integrations')
const f = { key: 'foo', label: 'Input', type: 'string' }
const field = (extra: object) => ({ inputs: [{ ...f, ...extra }] })
const input = '/actions/0/inputs/0'
const cases: [string, unknown, string, string][] = [
  ['id', 'UP', '/id', 'Invalid'],
  ['manifestVersion', 2, '/manifestVersion', 'Invalid literal'],
  ['version', 'dev', '/version', 'Invalid'],
  ['triggers.0.intervalSeconds', 30, '/triggers/0/intervalSeconds', '60'],
  ['actions.0.key', 'new_issue', '/actions/0/key', 'Duplicate operation'],
  ['actions.0.inputs', [f, f], input.replace('/0/inputs/0', '/0/inputs/1/key'), 'Duplicate field'],
  [
    'actions.0.inputs.1.dynamicOptions.operation',
    'bad',
    '/actions/0/inputs/1/dynamicOptions/operation',
    'Unknown action',
  ],
  ['actions.0.inputs.1.dependsOn', ['bad'], '/actions/0/inputs/1/dependsOn/0', 'Unknown sibling'],
  [
    'actions.0',
    field({ visibleWhen: { any: [{ field: 'oops', op: 'exists' }] } }),
    input + '/visibleWhen/any/0/field',
    'Unknown sibling',
  ],
  ['triggers.0.kind', 'schedule', '/triggers/0/inputs', 'cron'],
  ['actions.0', field({ type: 'select' }), input, 'options source'],
  ['actions.0.inputs.1.options', [], '/actions/0/inputs/1', 'options source'],
  ['actions.0', field({ type: 'list', fields: [] }), input + '/fields', 'Nested fields'],
  ['actions.0', field({ type: 'group' }), input + '/fields', 'Nested fields'],
  ['actions.0', field({ fields: [f] }), input + '/fields', 'Unexpected nested'],
  ['actions.0', field({ secret: true }), input + '/secret', 'Secrets'],
  ['actions.0.operation.url', '{{x()}}', '/actions/0/operation/url', 'Invalid template'],
  ['actions.0', field({ default: 42 }), input + '/default', 'Invalid default'],
  ['actions.0.agent', undefined, '/actions/0/agent', 'classification'],
  ['actions.0.operation.method', 'DELETE', '/actions/0/agent/classification', 'destructive'],
  ['actions.0.inputs.0.$ref', '#/bad', input + '/$ref', 'Invalid field reference'],
  [
    'actions.0.inputs.0.$ref',
    '#/definitions/fields/missing',
    input + '/$ref',
    'Invalid field reference',
  ],
  [
    'definitions.fields.repo.$ref',
    '#/definitions/fields/repo',
    '/definitions/fields/repo/$ref',
    'Circular',
  ],
  ['actions.0', field({ type: 'resource' }), input + '/resource', 'configuration'],
  [
    'actions.0',
    field({ type: 'resource', resource: { modes: ['list'] } }),
    input + '/resource/list',
    'List operation',
  ],
  [
    'actions.0',
    field({ type: 'resource', resource: { modes: ['url'] } }),
    input + '/resource/urlPattern',
    'Named id',
  ],
  ['actions.0', field({ type: 'dynamic' }), input, 'Missing dynamicFields'],
  ['actions.1.operation.paginate.maxPages', 101, '/actions/1/operation/paginate/maxPages', '100'],
  [
    'triggers.1.subscribe.create.url',
    '{{trigger.body.id}}',
    '/triggers/1/subscribe/create/url',
    'Forbidden subscription',
  ],
  ['provenance', { source: 'llm' }, '/provenance/license', 'Required'],
  ['provenance', { source: 'openapi', license: 'MIT' }, '/provenance/url', 'Required'],
  ['actions.0', field({ key: 'constructor' }), input + '/key', 'Unsafe key'],
  ['actions.0.operation.timeoutMs', 120001, '/actions/0/operation/timeoutMs', '120000'],
]
test.each(cases)('rejects %s • %s', (path, value, pointer, message) => {
  const data = structuredClone(seed)
  const parts = path.split('.')
  const key = parts.pop()!
  const parent = parts.reduce(
    (obj, k) => obj[k] as Record<string, unknown>,
    data as Record<string, unknown>,
  )
  parent[key] = path === 'actions.0' ? { ...data.actions[0], ...(value as object) } : value
  const result = IntegrationManifestSchema.safeParse(data)
  expect(result.success).toBe(false)
  if (!result.success)
    expect(issues(result.error)).toContainEqual({
      pointer,
      message: expect.stringContaining(message),
    })
})
test('inlines equivalent references and honors overrides', () => {
  const m = IntegrationManifestSchema.parse(seed)
  expect(m.actions[0].inputs[0]).toEqual(seed.definitions.fields.repo)
  expect(m.triggers[0].inputs[0]).toEqual(m.actions[0].inputs[0])
  expect(ManifestShape.parse(m)).toEqual(m)
  const d = structuredClone(seed)
  Object.assign(d.actions[0].inputs[0], { label: 'Override' })
  expect(IntegrationManifestSchema.parse(d).actions[0].inputs[0].label).toEqual('Override')
})
test('JSON schema export has resolvable local references', () => {
  const schema = manifestJsonSchema()
  const refs = [...JSON.stringify(schema).matchAll(/"\$ref":"#\/(.*?)"/g)]
  expect(refs.length).toBeGreaterThan(5)
  for (const [, path] of refs) {
    const target = path
      .split('/')
      .reduce<unknown>((v, k) => getPath(v, '[' + JSON.stringify(k) + ']'), schema)
    expect(target, path).toBeDefined()
  }
})
test('all seed fields survive JSON transport and conversion', () => {
  for (const m of registry.list()) {
    const lists = [...m.triggers, ...m.actions].map((o) => o.inputs)
    if ('fields' in m.auth && m.auth.fields) lists.push(m.auth.fields)
    for (const fields of lists)
      expect(
        jsonSchemaToFieldSpec(JSON.parse(JSON.stringify(fieldSpecToJsonSchema(fields)))),
      ).toEqual(fields)
    for (const op of m.actions)
      expect(operationToMcpTool(m, op)).toMatchObject({
        name: m.id + '__' + op.key,
        annotations: { destructiveHint: op.agent?.classification === 'destructive' },
      })
  }
})
