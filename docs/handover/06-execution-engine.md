# 06: Execution engine

## Job queue (`packages/db/src/queue.ts`)

Define a `Queue` interface (`enqueue`, `lease`, `heartbeat`, `complete`, `fail`, `redrive`, `reap`) and implement `SqliteQueue` behind it. **pg-boss (MIT)** is the documented Postgres implementation for later; don't build it in the MVP, but keep the interface narrow enough that it fits. No full workflow engine (Temporal, Trigger.dev, Windmill, Inngest) is used: they all need Postgres/Redis or carry incompatible licences.

SQLite settings: WAL, `busy_timeout = 5000`, and every lease in a `BEGIN IMMEDIATE` transaction.

- `enqueue(type, payload, { runAt?, maxAttempts? = 5, dedupeKey? })`. `dedupeKey` is unique among non-`done` jobs (partial unique index); a duplicate enqueue returns the existing job instead of inserting (e.g. `trigger.poll:<workflowId>`, `run.execute:<runId>`).
- `lease(workerId, types, leaseMs = 60_000)`: one atomic `UPDATE … WHERE id = (SELECT id FROM jobs WHERE status='pending' AND run_at <= now ORDER BY run_at LIMIT 1) RETURNING *`. The update sets `status='leased'`, `leased_until` and `leased_by`.
- `heartbeat(jobId)` extends the lease. `complete(jobId, workerId)` and `fail(jobId, workerId, err)` only update `WHERE id = ? AND leased_by = ?` (a worker whose lease expired can't overwrite a newer attempt). `fail`: retry with backoff `min(2^attempts * 1s, 5 min) + jitter`, or mark `dead` once attempts reach max.
- A reaper re-queues jobs whose `leased_until < now` (crashed worker).
- `redrive(jobId | filter)` moves `dead` jobs back to `pending` with attempts reset. Exposed as `POST /api/runs/:id/redrive` (and an MCP tool) for runs whose job died.
- The worker loop polls every 500 ms when idle. Concurrency is set by `WORKER_CONCURRENCY` (default 4). It shuts down gracefully on SIGTERM: it stops leasing and finishes the jobs in flight.

## Triggers

| Kind | Mechanism |
|---|---|
| `webhook` | API ingress stores a `trigger_event` → enqueues `run.execute`. If the trigger has `challenge`, echo the handshake. If it has `subscribe`: on **enable**, generate a secret if asked, run `create`, and store `externalId` + secret (encrypted) in `trigger_state`; on **disable** or delete, run `delete` (404 counts as success); a daily `trigger.webhookCheck` job runs `check` and re-creates on 404; `renew` runs on its schedule. A failed `create` fails the enable with the API's error message. |
| `schedule` | On enable, compute `next_fire_at` from the `cron` input (timezone input optional, default UTC) and enqueue `trigger.schedule` at that time. When it runs: create the event `{ firedAt, scheduledFor }`, enqueue the run, compute the next fire and enqueue the next job. Disabling the workflow makes stale jobs no-ops: check `enabled` and `workflow.version`. |
| `polling` | On enable, run the operation once (all pages, see pagination) to **prime**: record the cursor / dedupe keys, and apply `firstRun` (`emitNone` default: start no runs; `emitLatest`: one run for the newest item; `emitAll`). Then enqueue `trigger.poll` every `intervalSeconds` (with `dedupeKey: trigger.poll:<workflowId>`). New items are chosen by `dedupe.strategy`: `seenKeys` keeps items whose `dedupeKey` is unseen (seen-set capped at 1000); `timestamp` / `lastId` keep items whose `dedupe.path` value is greater than the stored cursor. Update `cursor.value` from `cursor.path` + `aggregate` after each poll. Each new item becomes one trigger_event (unique on workflow + dedupe key) and one run, oldest first. |

## Running a workflow (`run.execute` job)

```
load run + workflow (pinned to run.workflow_version's definition snapshot stored on the run at enqueue)
status = running
scope = { trigger: triggerOutput, steps: {} }
for step in definition.steps starting at run.resume_step_index:
  spec = registry.getOperation(step.integrationId, step.operationKey)
  if a step_run for this step is in status "running" from a previous attempt (crash mid-call):
       if spec.agent.idempotent or the operation has idempotencyKeyHeader: re-execute with the same idempotency key
       else: mark it "unknown" with error "Worker stopped during the call; the request may have been sent", fail the run (replay is manual)
  resolvedInputs = resolveTemplates(step.inputs, scope)          // record warnings
  validate resolvedInputs against buildZodFromFields(spec.inputs, {allowTemplates:false}) → fail step on error
  insert step_run status=running (with idempotency_key = hash(runId, stepId)) BEFORE the call
  result = executeOperation(spec, resolvedInputs, connectionSecrets, scope)
  update step_run with the result (redacted); set run.resume_step_index = index + 1
  if result.kind == "filtered": run.status = filtered; stop (remaining steps not recorded)
  if result.kind == "error":
       if retryable (network, 429, 5xx, or operation.retry.on) and attempt < (operation.retry.maxAttempts ?? 3):
            wait = max(backoff 1s/4s/16s, Retry-After); if wait > 30 s, re-enqueue run.execute at now + wait (resume pointer) instead of sleeping
            else retry in-process
       else run.status = failed; stop
  scope.steps[step.id] = { output: result.output }
run.status = success
```

- Snapshot `definition_json` onto the run row (add a `definition_json` column to `runs`) when it is enqueued. Editing a workflow then never changes a run that is in flight.
- The whole-run job does **not** re-execute steps that already succeeded when the job itself is retried after a crash. It resumes from `runs.resume_step_index` (add this column), and treats a leftover `running` step_run as described above. This gives "possibly executed" honesty instead of silently re-sending a POST.

## Operation executors (`packages/engine`)

| Kind | Behaviour |
|---|---|
| `http` (declarative) | Inline `$ref`s at registry load. Build the request from `HttpOperation`: resolve templates with scope `{inputs, connection, trigger, steps}`, apply `auth.apply` (or the OAuth2 bearer), refresh OAuth2 tokens when `expires_at` is less than 60 s away (persist the new tokens), send with `undici` and a timeout, check `successStatus`, then evaluate `expect` rules (fail with the rule's message), then pick `output.path` and apply `output.map`. Non-JSON bodies are returned as text. Additional behaviour:
- **Pagination:** follow `paginate` up to `maxPages`, concatenating `itemsPath` arrays; `linkHeader` follows `rel="next"`. Used by actions, polling and dynamic options alike (dynamic options fetch one page per request and return `nextCursor`).
- **Idempotency:** when `idempotencyKeyHeader` is set, send the step_run's stable key.
- **Rate limits:** a per-connection token bucket from `manifest.rateLimit` (in-memory per worker, plus the shared 429/Retry-After handling).
- **Session auth:** run `session.operation`, cache the token in the connection's encrypted secrets, re-run once on 401 or expiry.
- **OAuth2:** `oauth4webapi` with `tokenRequestAuth`, `refreshUrl`, `tokenParams`; persist refreshed tokens.
- **Files:** `file` fields and `multipart` bodies read from `DATA_DIR/files/<id>` (7-day TTL, pruned by `maintenance.prune`); file outputs are `{ fileId, name, mimeType, size }`. |
| `builtin: http.request` | Generic HTTP action. Inputs come from `core.http`'s manifest: method, url, headers (keyValue), query (keyValue), body type, and body. |
| `builtin: filter` | Evaluates the `condition` input. False → `{ kind: "filtered" }`. Output is `{ passed: true }`. |
| `builtin: formatter` | Operations selected by a `transform` select input: `text.upper`, `text.lower`, `text.trim`, `text.replace`, `text.split`, `number.format`, `date.format`, `json.parse`, `json.stringify`. Output is `{ value }`. |
| `builtin: delay` | Re-enqueues `run.execute` with `runAt = now + duration` (max 7 days) and a resume pointer to the next step. It does not sleep the worker. |
| `builtin: webhook.respond` | Reserved and validated. In the MVP it is a no-op that logs a warning. |

The engine exposes one function used by the worker, by step test, and by trigger test alike:

```ts
executeOperation(args: {
  manifest: IntegrationManifest; operation: ActionSpec | TriggerSpec;
  inputs: Record<string, unknown>; connection?: DecryptedConnection;
  scope: TemplateScope; signal: AbortSignal; mode: "run" | "test";
}): Promise<{ kind: "ok"; output: unknown; raw?: HttpExchange; warnings: string[] }
          | { kind: "filtered"; warnings: string[] }
          | { kind: "error"; error: StepError; retryable: boolean; raw?: HttpExchange; warnings: string[] }>
```

## Secrets and redaction

- `packages/db/src/crypto.ts` provides `encryptJson(obj)` → `{enc, iv, tag}` and `decryptJson(...)`. The key comes from `TRIGLOOP_ENCRYPTION_KEY`. Startup fails if the key is missing or isn't 32 bytes.
- The `redact(value, secrets)` helper replaces every occurrence of each secret string (length ≥ 4) with `"[redacted]"`. It also always masks the `authorization`, `cookie`, `x-api-key` and `proxy-authorization` headers. It is applied to step input, output, raw exchange, errors and logs.
- A unit test proves that a secret placed in a mock-service response echo never shows up in any `step_runs` column.

## Mock service (`apps/mock-service`, MockCRM)

The tests and the demo use these endpoints:

- `GET /contacts?since=` (requires `X-Api-Key: test-key`) → `{ items: [{id, name, email, createdAt}] }`
- `POST /contacts` → creates a contact and returns it
- `GET /owners` → used by a `dynamicOptions` example
- `POST /echo` → returns `{ method, headers, query, body }`
- `GET /flaky?failTimes=2&key=x` → returns 503 the first N times for a given key, then 200. Used by the retry tests.
- `GET /me` → `{ ok: true }` with a valid key, `200 { ok: false }` with a wrong one (tests `expect`)
- `GET /contacts?since=&cursor=&limit=` → `{ items, nextCursor }` (tests pagination and the timestamp cursor); `DELETE /contacts/:id`
- `POST /contacts` honours `Idempotency-Key` (same key → same contact, no duplicate)
- `GET /owners?q=&cursor=` → searchable, paged options
- `POST /webhooks` `{ url, secret, events }` → `{ id }`, `GET|DELETE /webhooks/:id`; creating a contact then POSTs a signed event (`x-mock-signature: sha256=<hmac>`) to every registered URL (tests the subscribe lifecycle)
- `GET /ratelimited` → 429 with `Retry-After: 2` on the first call per key
- `POST /__reset` → clears in-memory state between tests
- `GET /oauth/authorize`, `POST /oauth/token` → a fake OAuth2 provider, so the M8 flow can be tested end to end offline
