import { z } from 'zod'
import { FieldSpecSchema, DynamicFieldsSchema, key } from './fields'
import {
  HttpOperationSchema as http,
  AuthApplySchema,
  OAuth2SpecSchema,
  SessionSpecSchema,
} from './http'
import { inlineFields, validateManifest } from './validate'

const str = z.string(),
  positive = z.number().int().positive(),
  fields = z.array(FieldSpecSchema)
const auth = { fields, test: http.optional(), label: str.optional() }
const applied = { ...auth, apply: AuthApplySchema }
export const AuthSpecSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('none') }),
  z.object({ type: z.literal('apiKey'), ...applied }),
  z.object({ type: z.literal('bearer'), ...applied }),
  z.object({ type: z.literal('basic'), ...applied }),
  z.object({ type: z.literal('session'), ...applied, session: SessionSpecSchema }),
  z.object({
    ...auth,
    type: z.literal('oauth2'),
    fields: fields.optional(),
    oauth2: OAuth2SpecSchema,
  }),
])
export type AuthSpec = z.infer<typeof AuthSpecSchema>
export const JsonSchemaLiteSchema = z.record(z.unknown())
export type JsonSchemaLite = z.infer<typeof JsonSchemaLiteSchema>
const opKey = str.regex(/^[a-z][a-zA-Z0-9_]*$/)
export const OperationBaseSchema = z.object({
  key: opKey,
  name: str.min(1),
  description: str,
  hidden: z.boolean().optional(),
  inputs: fields,
  sample: z.unknown().optional(),
  outputSchema: JsonSchemaLiteSchema.optional(),
  dynamicFields: DynamicFieldsSchema.optional(),
  agent: z
    .object({
      classification: z.enum(['read', 'write', 'destructive']),
      idempotent: z.boolean().optional(),
      description: str.optional(),
      exposeAsTool: z.boolean().optional(),
    })
    .optional(),
})
export const WebhookVerifySchema = z.object({
  type: z.literal('hmacSha256'),
  header: str,
  secretField: str,
  prefix: str.optional(),
})
export const WebhookSubscribeSchema = z.object({
  create: http,
  delete: http,
  check: http.optional(),
  renew: z.object({ operation: http, everyHours: positive }).optional(),
  idPath: str,
  generateSecret: z.boolean().optional(),
})
const op = OperationBaseSchema
export const TriggerSpecSchema = z.discriminatedUnion('kind', [
  op.extend({
    kind: z.literal('webhook'),
    verify: WebhookVerifySchema.optional(),
    dedupeKey: str.optional(),
    respond: z
      .object({ status: z.number().int().min(100).max(599), body: z.unknown().optional() })
      .optional(),
    subscribe: WebhookSubscribeSchema.optional(),
    challenge: z.object({ queryParam: str, respondWith: z.literal('echo') }).optional(),
  }),
  op.extend({ kind: z.literal('schedule') }),
  op.extend({
    kind: z.literal('polling'),
    operation: http,
    intervalSeconds: positive.min(60),
    itemsPath: str.optional(),
    dedupeKey: str.min(1),
    order: z.enum(['newestFirst', 'oldestFirst']).optional(),
    dedupe: z
      .object({ strategy: z.enum(['seenKeys', 'timestamp', 'lastId']), path: str.optional() })
      .optional(),
    cursor: z.object({ path: str, aggregate: z.enum(['max', 'last']) }).optional(),
    firstRun: z.enum(['emitNone', 'emitLatest', 'emitAll']).optional(),
  }),
])
export const ActionSpecSchema = z.discriminatedUnion('kind', [
  op.extend({ kind: z.literal('http'), operation: http }),
  op.extend({
    kind: z.literal('builtin'),
    builtin: z.enum(['http.request', 'filter', 'formatter', 'delay', 'webhook.respond']),
  }),
])
export type OperationBase = z.infer<typeof OperationBaseSchema>
export type TriggerSpec = z.infer<typeof TriggerSpecSchema>
export type ActionSpec = z.infer<typeof ActionSpecSchema>
export type WebhookSubscribe = z.infer<typeof WebhookSubscribeSchema>
export type WebhookVerify = z.infer<typeof WebhookVerifySchema>
export const integrationId = str.regex(/^[a-z][a-z0-9]*(\.[a-z0-9-]+)*$/)
export const ManifestShape = z.object({
  $schema: str.optional(),
  manifestVersion: z.literal(1),
  id: integrationId,
  name: str.min(1),
  description: str,
  version: str.regex(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-[\w.-]+)?(\+[\w.-]+)?$/),
  category: z.enum(['core', 'developer', 'communication', 'crm', 'productivity', 'data', 'other']),
  icon: str.optional(),
  brandColor: str.regex(/^#(?:[\da-f]{3}|[\da-f]{6})$/i).optional(),
  baseUrl: str.optional(),
  auth: AuthSpecSchema,
  triggers: z.array(TriggerSpecSchema),
  actions: z.array(ActionSpecSchema),
  docsUrl: str.optional(),
  definitions: z.object({ fields: z.record(FieldSpecSchema).optional() }).optional(),
  rateLimit: z
    .object({ requestsPerMinute: positive.optional(), concurrency: positive.optional() })
    .optional(),
  provenance: z
    .object({
      source: z.enum(['handwritten', 'openapi', 'activepieces', 'llm']),
      license: str.optional(),
      url: str.url().optional(),
      generatedAt: str.optional(),
    })
    .optional(),
})
export type IntegrationManifest = z.infer<typeof ManifestShape>
export const IntegrationManifestSchema = z.preprocess(
  inlineFields,
  ManifestShape.superRefine(validateManifest),
)
export const StepRefSchema = z.object({
  integrationId,
  operationKey: opKey,
  connectionId: str.optional(),
  inputs: z.record(key, z.unknown()),
  name: str.optional(),
})
export const WorkflowDefinitionSchema = z
  .object({
    version: z.literal(1),
    trigger: StepRefSchema.extend({ id: z.literal('trigger') }),
    steps: z.array(StepRefSchema.extend({ id: key })),
  })
  .superRefine((d, ctx) => {
    const ids = new Set(['trigger'])
    d.steps.forEach(({ id }, i) => {
      if (ids.has(id))
        ctx.addIssue({ code: 'custom', path: ['steps', i, 'id'], message: 'Duplicate step id' })
      ids.add(id)
    })
  })
export type StepRef = z.infer<typeof StepRefSchema>
export type WorkflowDefinition = z.infer<typeof WorkflowDefinitionSchema>
