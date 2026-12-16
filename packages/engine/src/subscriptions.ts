import { eq } from 'drizzle-orm'
import { decryptJson, triggerState, randomSecret, type Workflow, type Store } from '@trigloop/db'
import { getPath } from '@trigloop/templating'
import { defaults, type HttpOperation, type Values, type WebhookSubscribe } from '@trigloop/schema'
import { request, HttpFailure } from './http'
import { prepare, type Runtime } from './execute'
export function readState(store: Store, w: Workflow) {
  const row = store.db.select().from(triggerState).where(eq(triggerState.workflowId, w.id)).get()
  const secrets =
    row?.enc && row.iv && row.tag
      ? decryptJson(
          { enc: row.enc, iv: row.iv, tag: row.tag },
          store.config.TRIGLOOP_ENCRYPTION_KEY,
        )
      : {}
  return { cursor: row?.cursor ?? {}, secrets }
}
export function ingressUrl(store: Store, w: Workflow) {
  return store.config.PUBLIC_BASE_URL + '/hooks/' + w.id + '/' + w.webhookSecret
}
export async function triggerRequest(
  ctx: Runtime,
  w: Workflow,
  operation: HttpOperation,
  scope: Values,
) {
  const args = prepare(ctx, w.workspaceId, w.definition.trigger!, scope)
  if (!args.manifest || args.invalid || (args.manifest.auth.type !== 'none' && !args.connection))
    throw new HttpFailure('Invalid trigger or connection', 400)
  const { output } = await request({
    ...args,
    manifest: args.manifest,
    inputs: defaults(args.operation?.inputs ?? [], args.inputs),
    operation,
    additionalSecrets: [w.webhookSecret, (scope.webhook as Values)?.secret],
  })
  return output
}
export async function subscription(
  ctx: Runtime,
  w: Workflow,
  spec: WebhookSubscribe,
  action: 'create' | 'delete' | 'check' | 'renew',
  secrets: Values,
): Promise<Values> {
  const webhook = {
    url: ingressUrl(ctx.store, w),
    externalId: secrets.externalId,
    secret:
      action === 'create' ? (spec.generateSecret ? randomSecret() : undefined) : secrets.secret,
  }
  const operation = action === 'renew' ? spec.renew?.operation : spec[action]
  if (!operation) return secrets
  try {
    const output = await triggerRequest(ctx, w, operation, { webhook })
    if (action === 'create') {
      const externalId = getPath(output, spec.idPath)
      if (externalId == null || externalId === '')
        throw new HttpFailure('Subscription did not return an ID', 422)
      return { ...secrets, externalId, secret: webhook.secret }
    }
  } catch (e) {
    if (!(e instanceof HttpFailure) || e.status !== 404 || action === 'create') throw e
    if (action !== 'delete') return subscription(ctx, w, spec, 'create', secrets)
  }
  return action === 'delete' ? { signing: secrets.signing } : secrets
}
