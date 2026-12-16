import { setEnabled, changingTrigger, ingressUrl } from '@trigloop/engine'
import { ask, needsApproval } from './requests'
import { and, eq, desc } from 'drizzle-orm'
import { z } from 'zod'
import {
  workflows,
  triggerState,
  randomSecret,
  type Workflow,
  type Draft,
  decryptJson,
} from '@trigloop/db'
import {
  StepRefSchema,
  WorkflowDefinitionSchema,
  activeFields,
  buildZodFromFields,
  secretPlaceholder,
} from '@trigloop/schema'
import {
  type Context,
  ApiError,
  invalid,
  need,
  manifest,
  meta,
  params,
  name,
  workspace,
} from './context'
const draft = z.object({
  version: z.literal(1),
  trigger: StepRefSchema.extend({ id: z.literal('trigger') }).optional(),
  steps: z.array(StepRefSchema.extend({ id: name })),
})
export function checkDefinition(ctx: Context, ws: string, definition: Draft, strict = false) {
  const { registry, store } = ctx
  if (!definition.trigger) {
    if (strict || definition.steps.length) invalid('Select a trigger')
    return definition
  }
  const def = WorkflowDefinitionSchema.parse(definition)
  for (const step of [def.trigger, ...def.steps]) {
    const m = manifest(registry, step.integrationId)
    const op = (step.id === 'trigger' ? m.triggers : m.actions).find(
      (o) => o.key === step.operationKey && !o.hidden,
    )
    if (!op) return invalid('Unknown operation')
    if (step.connectionId) {
      const row = store.connection(ws, step.connectionId)
      if (!row || row.integrationId !== m.id) invalid('Invalid connection')
      if (strict && row?.status !== 'ok') invalid('Test the connection before enabling')
    } else if (strict && m.auth.type !== 'none') invalid('Connection required')
    const fields = activeFields(op.inputs, step.inputs)
    const parsed = buildZodFromFields(fields, { allowTemplates: true, partial: !strict }).safeParse(
      step.inputs,
    )
    if (!parsed.success)
      invalid(
        'Check the inputs for ' + op.name,
        parsed.error.issues.map((i) => ({ path: i.path, message: i.message })),
      )
    step.inputs = parsed.data
  }
  return def
}
export function webhookUrl(ctx: Context, w: Workflow) {
  return ingressUrl(ctx.store, w)
}
export function showWorkflow(ctx: Context, w: Workflow, agent = false) {
  const { webhookSecret: _secret, workspaceId: _ws, ...safe } = w
  const t = w.definition.trigger
  const hook = t && ctx.registry.getOperation(t.integrationId, t.operationKey)?.kind === 'webhook'
  return { ...safe, webhookUrl: hook && !agent ? webhookUrl(ctx, w) : undefined }
}
function signingKey(ctx: Context, definition: Draft) {
  const t = definition.trigger
  const op = t && ctx.registry.getOperation(t.integrationId, t.operationKey)
  if (op?.kind === 'webhook' && op.verify && op.verify.secretField !== '$subscription')
    return op.verify.secretField
}
export function recover(ctx: Context, row: Workflow, def: Draft) {
  const key = signingKey(ctx, def)
  if (key && def.trigger && secretPlaceholder.safeParse(def.trigger.inputs[key]).success) {
    const state = ctx.store.db
      .select()
      .from(triggerState)
      .where(eq(triggerState.workflowId, row.id))
      .get()
    if (!state?.enc || !state.iv || !state.tag || key !== signingKey(ctx, row.definition))
      invalid('Signing secret required')
    def.trigger.inputs[key] = decryptJson(
      { enc: state.enc, iv: state.iv, tag: state.tag },
      ctx.store.config.TRIGLOOP_ENCRYPTION_KEY,
    ).signing
  }
  return def
}
export function workflowRoutes(ctx: Context) {
  const { app, store } = ctx,
    { db } = store
  const where = (ws: string, id: string) => and(eq(workflows.workspaceId, ws), eq(workflows.id, id))
  app.get(
    '/api/workflows',
    { schema: meta('listWorkflows', 'List workflows and latest run status') },
    (req) =>
      db
        .select()
        .from(workflows)
        .where(eq(workflows.workspaceId, workspace(req)))
        .orderBy(desc(workflows.updatedAt))
        .all()
        .map((w) => ({
          ...showWorkflow(ctx, w, !!req.actor.tokenId),
          lastRun: store.lastRun(workspace(req), w.id)?.status,
        })),
  )
  app.post(
    '/api/workflows',
    {
      schema: {
        ...meta('createWorkflow', 'Create a disabled workflow draft', 'build'),
        body: z.object({ name }),
      },
    },
    (req) =>
      showWorkflow(
        ctx,
        db
          .insert(workflows)
          .values({
            workspaceId: workspace(req),
            name: req.body.name,
            definition: { version: 1, steps: [] },
            webhookSecret: randomSecret(),
          })
          .returning()
          .get(),
      ),
  )
  app.get(
    '/api/workflows/:id',
    { schema: { ...meta('getWorkflow', 'Read a workflow and its definition'), params } },
    (req) =>
      showWorkflow(ctx, need(store.workflow(workspace(req), req.params.id)), !!req.actor.tokenId),
  )
  app.put(
    '/api/workflows/:id',
    {
      schema: {
        ...meta('updateWorkflow', 'Validate and version a workflow draft', 'build'),
        params,
        body: z.object({ name, definition: draft }),
      },
    },
    (req) =>
      store.atomic(() => {
        const ws = workspace(req),
          w = need(store.workflow(ws, req.params.id))
        if (changingTrigger(w.id)) invalid('Activation in progress')
        if (w.enabled) invalid('Disable the workflow before editing it')
        const definition = checkDefinition(ctx, ws, recover(ctx, w, req.body.definition))
        const key = signingKey(ctx, definition)
        if (key && definition.trigger?.inputs[key]) {
          if (req.actor.tokenId) throw new ApiError(403, 'Credentials require a human', 'FORBIDDEN')
          const secret = store.encrypt({ signing: definition.trigger.inputs[key] })
          db.insert(triggerState)
            .values({ workflowId: w.id, ...secret })
            .onConflictDoUpdate({ target: triggerState.workflowId, set: secret })
            .run()
          definition.trigger.inputs[key] = { __secret: 'set' }
        }
        const row = db
          .update(workflows)
          .set({ definition, name: req.body.name, version: w.version + 1 })
          .where(where(ws, w.id))
          .returning()
          .get()
        return showWorkflow(ctx, row, !!req.actor.tokenId)
      }),
  )
  for (const enabled of [true, false]) {
    const action = enabled ? 'enable' : 'disable'
    app.post(
      '/api/workflows/:id/' + action,
      { schema: { ...meta(action + 'Workflow', action + ' a workflow', 'build'), params } },
      async (req) => {
        const ws = workspace(req),
          row = need(store.workflow(ws, req.params.id))
        if (enabled) {
          checkDefinition(ctx, ws, recover(ctx, row, structuredClone(row.definition)), true)
          if (!row.enabled && needsApproval(ctx, req.actor, row))
            return ask(ctx, req.actor, 'workflow.enable', { workflowId: row.id })
        }
        return showWorkflow(ctx, await setEnabled(ctx, row, enabled), !!req.actor.tokenId)
      },
    )
  }
  app.delete(
    '/api/workflows/:id',
    { schema: { ...meta('deleteWorkflow', 'Delete a workflow and its history', 'build'), params } },
    async (req) => {
      const row = need(store.workflow(workspace(req), req.params.id))
      await setEnabled(ctx, row, false)
      need(
        db
          .delete(workflows)
          .where(where(workspace(req), req.params.id))
          .returning()
          .get(),
      )
      return { ok: true }
    },
  )
}
