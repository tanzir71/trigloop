import { timingSafeEqual, createHmac, createHash } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { z } from 'zod'
import { eq, desc } from 'drizzle-orm'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { triggerEvents, workflows, redact } from '@trigloop/db'
import { readState, enqueueEvent, triggerRequest, changingTrigger } from '@trigloop/engine'
import { getPath } from '@trigloop/templating'
import { type Context, ApiError, need, meta, params, workspace, invalid } from './context'
import type { TestOutputs } from './runs'
function equal(a: string, b: string) {
  const digest = (s: string) => createHash('sha256').update(s).digest()
  return timingSafeEqual(digest(a), digest(b))
}
export async function triggerRoutes(ctx: Context, tests: TestOutputs) {
  const { app, store, registry } = ctx,
    { db } = store
  app.post(
    '/api/workflows/:id/trigger/test',
    {
      schema: {
        ...meta(
          'testTrigger',
          'Get a recent webhook event, poll once or simulate a schedule',
          'run',
        ),
        params,
        querystring: z.object({ waitMs: z.coerce.number().int().min(0).max(30000).default(30000) }),
      },
    },
    async (req, res) => {
      const w = need(store.workflow(workspace(req), req.params.id))
      const trigger = need(w.definition.trigger)
      const spec = need(
        registry.get(trigger.integrationId)?.triggers.find((o) => o.key === trigger.operationKey),
      )
      let output: unknown
      if (spec.kind === 'webhook') {
        const end = Date.now() + req.query.waitMs
        for (;;) {
          const row = db
            .select()
            .from(triggerEvents)
            .where(eq(triggerEvents.workflowId, w.id))
            .orderBy(desc(triggerEvents.id))
            .get()
          if (row) {
            output = row.payload
            break
          }
          if (Date.now() >= end || res.raw.destroyed) break
          await sleep(Math.min(250, end - Date.now()))
        }
      } else if (spec.kind === 'schedule') output = { firedAt: new Date().toISOString() }
      else {
        const data = await triggerRequest(ctx, w, spec.operation, { cursor: { value: '' } })
        const items = Array.isArray(data) ? data : getPath(data, spec.itemsPath)
        if (!Array.isArray(items)) return invalid('Polling operation did not return a list')
        output = items[0]
      }
      if (output == null) return { output: null, waiting: true }
      tests.set(w, 'trigger', output)
      return { output }
    },
  )
  await app.register(async (child) => {
    const ingress = child.withTypeProvider<ZodTypeProvider>()
    ingress.removeAllContentTypeParsers()
    ingress.addContentTypeParser('*', { parseAs: 'buffer' }, (req, body, done) => {
      req.rawBody = Buffer.isBuffer(body) ? body : Buffer.from(body)
      const text = body.toString()
      const type = req.headers['content-type'] ?? ''
      try {
        if (type.includes('json')) done(null, text ? JSON.parse(text) : null)
        else if (type.includes('x-www-form-urlencoded'))
          done(null, Object.fromEntries(new URLSearchParams(text)))
        else done(null, text)
      } catch {
        done(new ApiError(400, 'Invalid payload'))
      }
    })
    for (const method of ['POST', 'PUT', 'GET'] as const)
      ingress.route({
        method,
        url: '/hooks/:workflowId/:secret',
        schema: {
          ...meta(
            method === 'GET'
              ? 'webhookChallenge'
              : method === 'PUT'
                ? 'receiveWebhookPut'
                : 'receiveWebhook',
            'Receive a workflow event or verify a subscription',
            'public',
          ),
          params: z.object({ workflowId: z.string(), secret: z.string() }),
        },
        handler: async (req, res) => {
          const { workflowId, secret } = req.params
          const w = db.select().from(workflows).where(eq(workflows.id, workflowId)).get()
          const missing = () => {
            throw new ApiError(404, 'Not found', 'NOT_FOUND')
          }
          if (!w || !equal(secret, w.webhookSecret)) return missing()
          const t = w.definition.trigger
          const spec = t && registry.getOperation(t.integrationId, t.operationKey)
          if (spec?.kind !== 'webhook') return missing()
          const query = req.query as Record<string, string>
          if (
            spec.challenge &&
            Object.hasOwn(query, spec.challenge.queryParam) &&
            (w.enabled || changingTrigger(w.id))
          )
            return res.type('text/plain').send(String(query[spec.challenge.queryParam]))
          if (method === 'GET' || !w.enabled) return missing()
          const { secrets } = readState(store, w)
          const headers = { ...req.headers }
          delete headers.cookie
          delete headers.authorization
          delete headers['proxy-authorization']
          if (spec.verify) {
            const { secretField, prefix = '', header } = spec.verify
            const key = secretField === '$subscription' ? secrets.secret : secrets.signing
            const actual = String(headers[header.toLowerCase()] ?? '')
            delete headers[header.toLowerCase()]
            if (
              !key ||
              !equal(
                actual,
                prefix +
                  createHmac('sha256', String(key))
                    .update(req.rawBody ?? Buffer.alloc(0))
                    .digest('hex'),
              )
            )
              throw new ApiError(401, 'Invalid signature', 'BAD_SIGNATURE')
          }
          const payload = redact(
            { body: req.body, headers, query, method, receivedAt: new Date().toISOString() },
            [secrets, w.webhookSecret],
          )
          const key = spec.dedupeKey ? getPath(payload, spec.dedupeKey) : undefined
          const run = enqueueEvent(store, w, payload, key == null ? undefined : String(key))
          if (spec.respond) return res.code(spec.respond.status).send(spec.respond.body)
          return { accepted: true, runId: run?.id, duplicate: !run || undefined }
        },
      })
  })
}
