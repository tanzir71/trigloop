import { z } from 'zod'
import { ConditionOpSchema, key } from './fields'
const str = z.string(),
  positive = z.number().int().positive(),
  strings = z.record(str)
export const ResponseExpectSchema = z.object({
  path: str,
  op: ConditionOpSchema,
  value: z.unknown().optional(),
  message: str.optional(),
})
const page = { itemsPath: str.optional(), maxPages: positive.max(100).optional() }
export const PaginateSchema = z.discriminatedUnion('type', [
  z.object({
    ...page,
    type: z.literal('cursor'),
    cursorPath: str,
    param: str,
    in: z.enum(['query', 'body']).optional(),
  }),
  z.object({ ...page, type: z.literal('offset'), param: str, limitParam: str, limit: positive }),
  z.object({
    ...page,
    type: z.literal('page'),
    param: str,
    start: z.number().int().optional(),
    limitParam: str.optional(),
    limit: positive.optional(),
  }),
  z.object({ ...page, type: z.literal('linkHeader') }),
])
const status = z.number().int().min(100).max(599)
export const HttpOperationSchema = z.object({
  method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']),
  url: str.min(1),
  headers: strings.optional(),
  query: strings.optional(),
  body: z
    .discriminatedUnion('type', [
      z.object({ type: z.literal('json'), value: z.unknown() }),
      z.object({ type: z.literal('form'), value: strings }),
      z.object({ type: z.literal('raw'), value: str, contentType: str }),
      z.object({ type: z.literal('fromInput'), key }),
      z.object({
        type: z.literal('multipart'),
        parts: z.record(z.union([str, z.object({ file: str })])),
      }),
    ])
    .optional(),
  output: z.object({ path: str.optional(), map: strings.optional() }).optional(),
  successStatus: z.array(status).optional(),
  expect: z.array(ResponseExpectSchema).optional(),
  timeoutMs: positive.max(120000).optional(),
  paginate: PaginateSchema.optional(),
  idempotencyKeyHeader: str.optional(),
  retry: z
    .object({
      on: z.array(status).optional(),
      respectRetryAfter: z.boolean().optional(),
      maxAttempts: positive.optional(),
    })
    .optional(),
})
export const AuthApplySchema = z.object({
  headers: strings.optional(),
  query: strings.optional(),
  basic: z.object({ username: str, password: str }).optional(),
})
export const OAuth2SpecSchema = z.object({
  authorizeUrl: str.url(),
  tokenUrl: str.url(),
  scopes: z.array(str),
  scopeSeparator: str.optional(),
  pkce: z.boolean().optional(),
  clientIdEnv: key,
  clientSecretEnv: key,
  extraAuthorizeParams: strings.optional(),
  tokenPlacement: z.enum(['header', 'query']).optional(),
  refresh: z.boolean().optional(),
  tokenRequestAuth: z.enum(['body', 'basic']).optional(),
  refreshUrl: str.url().optional(),
  tokenParams: strings.optional(),
  accountInfo: z.object({ operation: HttpOperationSchema, labelPath: str }).optional(),
})
export const SessionSpecSchema = z.object({
  operation: HttpOperationSchema,
  tokenPath: str,
  expiresInPath: str.optional(),
})
export type HttpOperation = z.infer<typeof HttpOperationSchema>
export type Paginate = z.infer<typeof PaginateSchema>
export type ResponseExpect = z.infer<typeof ResponseExpectSchema>
export type AuthApply = z.infer<typeof AuthApplySchema>
export type OAuth2Spec = z.infer<typeof OAuth2SpecSchema>
export type SessionSpec = z.infer<typeof SessionSpecSchema>
