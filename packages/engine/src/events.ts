import { triggerEvents, runs, capped, redact, type Workflow, type Store } from '@trigloop/db'
import { WorkflowDefinitionSchema, type Values } from '@trigloop/schema'
import { eq } from 'drizzle-orm'

export function enqueueRun(store: Store, w: Workflow, triggerEventId: string, replayOf?: string) {
  return store.atomic(() => {
    const definition = WorkflowDefinitionSchema.parse(w.definition)
    const row = store.db
      .insert(runs)
      .values({
        workflowId: w.id,
        workspaceId: w.workspaceId,
        workflowVersion: w.version,
        definition,
        triggerEventId,
        replayOf,
      })
      .returning()
      .get()
    store.queue.enqueue(
      'run.execute',
      { runId: row.id, workspaceId: w.workspaceId },
      { dedupeKey: 'run.execute:' + row.id },
    )
    return row
  })
}
export function enqueueEvent(store: Store, w: Workflow, payload: Values, dedupeKey?: string) {
  return store.atomic(() => {
    const event = store.db
      .insert(triggerEvents)
      .values({ workflowId: w.id, payload: capped(redact(payload)), dedupeKey })
      .onConflictDoNothing()
      .returning()
      .get()
    return event && enqueueRun(store, w, event.id)
  })
}
export function triggerPayload(store: Store, eventId: string) {
  return store.db.select().from(triggerEvents).where(eq(triggerEvents.id, eventId)).get()?.payload
}
