import {
  activeFields,
  buildZodFromFields,
  evaluate,
  type ActionSpec,
  type TriggerSpec,
  type IntegrationManifest,
  type Values,
  type StepRef,
  type Condition,
} from '@trigloop/schema'
import type { IntegrationRegistry } from '@trigloop/schema/registry'
import { resolveTemplates } from '@trigloop/templating'
import { redact, type Store } from '@trigloop/db'
import { HttpFailure, request, type Exchange } from './http'
import type { Access } from './transport'
import { genericRequest, transform, delay } from './builtin'

export type Runtime = { store: Store; registry: IntegrationRegistry }
type Args = {
  manifest: IntegrationManifest
  operation: ActionSpec | TriggerSpec
  inputs: Values
  connection?: Values
  scope: Values
  signal: AbortSignal
  mode: 'run' | 'test'
  access?: Access
  idempotencyKey?: string
}
export type Result = (
  | { kind: 'ok'; output: unknown; raw?: Exchange; resumeAt?: number }
  | { kind: 'filtered' }
  | {
      kind: 'error'
      error: { message: string; status?: number }
      retryable: boolean
      retryAfterMs: number
      raw?: Exchange
    }
) & { warnings: string[] }
export function prepare(ctx: Runtime, workspaceId: string, step: StepRef, scope: Values) {
  const manifest = ctx.registry.get(step.integrationId)
  const operation = ctx.registry.getOperation(step.integrationId, step.operationKey)
  const warnings: string[] = []
  const row = step.connectionId ? ctx.store.connection(workspaceId, step.connectionId) : undefined
  const connection =
    row && row.integrationId === step.integrationId ? ctx.store.decrypt(row) : undefined
  const access = { workspaceId, store: ctx.store, connectionId: row?.id }
  let inputs: Values = {}
  try {
    inputs = resolveTemplates(step.inputs, scope, warnings) as Values
  } catch {
    return { manifest, operation, inputs, connection, access, scope, warnings, invalid: true }
  }
  return { manifest, operation, inputs, connection, access, scope, warnings, invalid: false }
}
export async function executeOperation(args: Args): Promise<Result> {
  const { operation: op, connection, manifest } = args,
    warnings: string[] = []
  const fail = (message: string): Result => ({
    kind: 'error',
    error: { message },
    retryable: false,
    retryAfterMs: 0,
    warnings,
  })
  try {
    if (manifest.auth.type !== 'none' && !connection) return fail('Connection required')
    const fields = activeFields(op.inputs, args.inputs)
    const parsed = buildZodFromFields(fields, { allowTemplates: false }).safeParse(args.inputs)
    if (!parsed.success)
      return fail('Invalid inputs: ' + parsed.error.issues.map((i) => i.path.join('.')).join(', '))
    const inputs: Values = parsed.data
    if (op.kind === 'http' || op.kind === 'polling') {
      const { output, raw } = await request({ ...args, operation: op.operation, inputs }, warnings)
      return { kind: 'ok', output, raw, warnings }
    }
    if (op.kind === 'builtin') {
      switch (op.builtin) {
        case 'http.request': {
          const { raw } = await request(
            { ...args, operation: genericRequest(inputs), inputs, literal: true },
            warnings,
          )
          return { kind: 'ok', output: raw, raw, warnings }
        }
        case 'filter':
          return evaluate(inputs.condition as Condition)
            ? { kind: 'ok', output: { passed: true }, warnings }
            : { kind: 'filtered', warnings }
        case 'formatter':
          return { kind: 'ok', output: { value: transform(inputs) }, warnings }
        case 'delay': {
          const resumeAt = delay(inputs)
          return {
            kind: 'ok',
            output: { resumedAt: new Date(resumeAt).toISOString() },
            resumeAt,
            warnings,
          }
        }
        case 'webhook.respond':
          warnings.push('Custom webhook responses are reserved')
          return { kind: 'ok', output: {}, warnings }
      }
    }
    return {
      kind: 'ok',
      output: op.kind === 'schedule' ? { firedAt: new Date().toISOString() } : op.sample,
      warnings,
    }
  } catch (err) {
    if (!(err instanceof HttpFailure))
      return fail('Operation failed. Check the input values and file references.')
    const retry = 'operation' in op ? op.operation.retry : undefined
    return {
      kind: 'error',
      error: { message: redact(err.message, connection), status: err.status },
      raw: err.raw,
      warnings,
      retryable:
        !err.status || err.status === 429 || err.status >= 500 || !!retry?.on?.includes(err.status),
      retryAfterMs: retry?.respectRetryAfter === false ? 0 : err.retryAfterMs,
    }
  }
}
export async function executePrepared(
  prepared: ReturnType<typeof prepare>,
  mode: Args['mode'],
  signal: AbortSignal,
  idempotencyKey?: string,
): Promise<Result> {
  const { manifest, operation, warnings, connection } = prepared
  if (!manifest || !operation || prepared.invalid)
    return {
      kind: 'error',
      error: { message: prepared.invalid ? 'Invalid template' : 'Operation unavailable' },
      retryable: false,
      retryAfterMs: 0,
      warnings,
    }
  const result = await executeOperation({
    ...prepared,
    manifest,
    operation,
    mode,
    signal,
    idempotencyKey,
  })
  return redact({ ...result, warnings: [...warnings, ...result.warnings] }, connection)
}
