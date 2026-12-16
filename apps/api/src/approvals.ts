import { z } from 'zod'
import { setTimeout as sleep } from 'node:timers/promises'
import { eq, and, isNull, gt, or } from 'drizzle-orm'
import { apiTokens, approvals, type Workflow } from '@trigloop/db'
import { setEnabled } from '@trigloop/engine'
import {
  type Context,
  meta,
  workspace,
  params,
  values,
  need,
  invalid,
  name,
  scopeSchema,
  ApiError,
} from './context'
import { ask, requestKind, actionData } from './requests'
import { install, runAction } from './agent-actions'
import { checkDefinition, recover, showWorkflow } from './workflows'
type Approval = typeof approvals.$inferSelect
function description(ctx: Context, row: Approval, agent: boolean) {
  const { id, status, expiresAt, kind, payload, resultRef } = row
  return {
    id,
    status,
    expiresAt,
    kind,
    resultRef,
    connectionId: kind.startsWith('connection.') ? resultRef : undefined,
    workflowId: kind === 'workflow.enable' ? payload.workflowId : undefined,
    payload: agent ? undefined : payload,
    workflow:
      !agent && kind === 'workflow.enable'
        ? showWorkflow(
            ctx,
            need(ctx.store.workflow(row.workspaceId, String(payload.workflowId))),
            true,
          )
        : undefined,
  }
}
export function approvalRoutes(ctx: Context) {
  const { store, app } = ctx,
    { db } = store
  const busy = new Set<string>()
  function read(ws: string, id: string, tokenId?: string) {
    const where = and(
      eq(approvals.workspaceId, ws),
      eq(approvals.id, id),
      tokenId ? eq(approvals.requestedByTokenId, tokenId) : undefined,
    )
    let row = need(db.select().from(approvals).where(where).get())
    if (row.expiresAt <= Date.now() && row.status === 'pending' && !busy.has(id)) {
      row = db
        .update(approvals)
        .set({ status: 'expired', decidedAt: Date.now() })
        .where(where)
        .returning()
        .get()
    }
    return row
  }
  app.post(
    '/api/approvals',
    {
      schema: {
        ...meta('createApproval', 'Request a time-limited human decision', 'token'),
        body: z.object({ kind: requestKind, payload: values }),
      },
    },
    (req) => ask(ctx, req.actor, req.body.kind, req.body.payload),
  )
  app.get(
    '/api/approvals/:id',
    {
      schema: {
        ...meta('getApproval', 'Check the status of your approval request'),
        params,
        querystring: z.object({ wait: z.coerce.number().min(0).max(30).default(0) }),
      },
    },
    async (req, res) => {
      const deadline = Date.now() + 1000 * req.query.wait
      for (;;) {
        const row = read(workspace(req), req.params.id, req.actor.tokenId)
        if (row.status !== 'pending' || Date.now() >= deadline || res.raw.destroyed)
          return description(ctx, row, !!req.actor.tokenId)
        await sleep(250)
      }
    },
  )
  app.post(
    '/api/approvals/:id/decision',
    {
      schema: {
        ...meta('decideApproval', 'Approve or reject a request as a signed-in human', 'session'),
        params,
        body: z.object({ approve: z.boolean(), connectionId: name.optional() }).strict(),
      },
    },
    async (req) => {
      const ws = workspace(req),
        { id } = req.params,
        row = read(ws, id)
      if (row.status !== 'pending' || busy.has(id))
        throw new ApiError(409, 'Request already handled or expired', 'CONFLICT')
      busy.add(id)
      try {
        let resultRef: string | undefined
        const { payload: p } = row
        if (req.body.approve) {
          const active = db
            .select()
            .from(apiTokens)
            .where(
              and(
                eq(apiTokens.workspaceId, ws),
                eq(apiTokens.id, row.requestedByTokenId),
                isNull(apiTokens.revokedAt),
                or(isNull(apiTokens.expiresAt), gt(apiTokens.expiresAt, Date.now())),
              ),
            )
            .get()
          if (!active) invalid('The requesting token is no longer active')
          switch (requestKind.parse(row.kind)) {
            case 'connection.create':
            case 'connection.reconnect': {
              const connection = need(store.connection(ws, req.body.connectionId ?? ''))
              if (
                connection.integrationId !== p.integrationId ||
                (p.connectionId && connection.id !== p.connectionId)
              )
                invalid('Unexpected connection')
              resultRef = connection.id
              break
            }
            case 'workflow.enable': {
              const w: Workflow = need(store.workflow(ws, String(p.workflowId)))
              if (w.version !== p.version) invalid('This workflow changed. Request fresh approval.')
              checkDefinition(ctx, ws, recover(ctx, w, structuredClone(w.definition)), true)
              await setEnabled(ctx, w, true)
              resultRef = w.id
              break
            }
            case 'integration.install':
              resultRef = install(ctx, p.manifest).id
              break
            case 'action.run': {
              const result = await runAction(ctx, req.actor, actionData.parse(p))
              if ('kind' in result && result.kind === 'error') invalid(result.error.message)
              resultRef = id
              break
            }
            case 'token.scope': {
              db.update(apiTokens)
                .set({ scopes: z.array(scopeSchema).parse(p.scopes) })
                .where(eq(apiTokens.id, active.id))
                .run()
              resultRef = active.id
              break
            }
          }
        }
        const decided = db
          .update(approvals)
          .set({
            status: req.body.approve ? 'approved' : 'rejected',
            decidedAt: Date.now(),
            resultRef,
          })
          .where(
            and(
              eq(approvals.workspaceId, ws),
              eq(approvals.id, id),
              eq(approvals.status, 'pending'),
            ),
          )
          .returning()
          .get()
        return description(ctx, decided, false)
      } finally {
        busy.delete(id)
      }
    },
  )
}
