import type { FastifyInstance, FastifyRequest } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'
import type { Store } from '@trigloop/db'
import type { IntegrationRegistry } from '@trigloop/schema/registry'
import type { IntegrationManifest } from '@trigloop/schema'
export type Server = FastifyInstance<
  import('fastify').RawServerDefault,
  import('fastify').RawRequestDefaultExpression,
  import('fastify').RawReplyDefaultExpression,
  import('fastify').FastifyBaseLogger,
  ZodTypeProvider
>
export type Context = { app: Server; store: Store; registry: IntegrationRegistry }
export type Actor = { userId: string; workspaceId: string; tokenId?: string; scopes: string[] }
declare module 'fastify' {
  interface FastifyRequest {
    actor: Actor
    rawBody?: Buffer
  }
  interface FastifySchema {
    operationId?: string
    description?: string
  }
}
export const scopeSchema = z.enum(['read', 'build', 'run', 'admin'])
type Scope = z.infer<typeof scopeSchema> | 'session' | 'public' | 'token'
export const meta = (operationId: string, description: string, scope: Scope = 'read') => ({
  operationId,
  description,
  'x-scope': scope,
})
export const params = z.object({ id: z.string().min(1) })
export const values = z.record(z.unknown())
export const name = z.string().trim().min(1).max(160)
export const credentials = z.object({ integrationId: name, label: name, values })
export const workspace = (req: FastifyRequest) => req.actor.workspaceId
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code = 'INVALID_REQUEST',
    readonly details?: unknown,
  ) {
    super(message)
  }
}
export function need<T>(obj: T | null | undefined, message = 'Not found'): T {
  if (obj == null) throw new ApiError(404, message, 'NOT_FOUND')
  return obj
}
export function invalid(message: string, details?: unknown): never {
  throw new ApiError(400, message, 'INVALID_REQUEST', details)
}
export function manifest(registry: IntegrationRegistry, id: string): IntegrationManifest {
  return registry.get(id) ?? invalid('Unknown integration')
}
