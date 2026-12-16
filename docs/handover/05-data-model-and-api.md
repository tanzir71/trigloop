# 05: Data model and API

## Tables (Drizzle, SQLite). IDs are ULIDs (text). Timestamps are integer epoch ms.

| Table | Columns | Notes |
|---|---|---|
| `users` | id, email (unique, lowercased), password_hash, created_at | argon2id |
| `sessions` | id, user_id, expires_at, created_at | httpOnly cookie `tl_session` |
| `workspaces` | id, name, owner_user_id, created_at | One per user in the MVP, created at signup |
| `connections` | id, workspace_id, integration_id, label, auth_type, secrets_enc (blob), secrets_iv, secrets_tag, meta_json (non-secret: account name, scopes, expires_at), status (`ok`/`error`/`expired`), last_tested_at, created_at, updated_at | Secrets are a JSON object encrypted as a whole |
| `oauth_states` | state (pk), workspace_id, integration_id, code_verifier, redirect_to, connection_id (nullable, for reconnect), expires_at | Expires after 10 min |
| `workflows` | id, workspace_id, name, enabled (bool), definition_json, webhook_secret, version (int, bump on save), created_at, updated_at | The definition is validated with `WorkflowDefinitionSchema` on every write |
| `trigger_state` | workflow_id (pk), cursor_json (polling: seen keys or cursor value; schedule: next_fire_at; webhook: externalId), secrets_enc/iv/tag (generated webhook secret), updated_at | |
| `trigger_events` | id, workflow_id, dedupe_key (nullable), payload_json, received_at | unique(workflow_id, dedupe_key) for idempotency |
| `runs` | id, workspace_id, workflow_id, workflow_version, trigger_event_id, status (`queued`/`running`/`success`/`failed`/`filtered`), definition_json (snapshot), resume_step_index, error_json, started_at, finished_at, replay_of (nullable) | |
| `step_runs` | id, run_id, step_id, integration_id, operation_key, attempt, idempotency_key, status (`running`/`success`/`failed`/`skipped`/`filtered`/`unknown`), input_json (resolved, redacted), output_json, raw_json (redacted HTTP exchange), error_json, warnings_json, started_at, finished_at | |
| `api_tokens` | id, workspace_id, user_id, name, token_hash (sha256), prefix (first 8 chars, shown in UI), scopes_json (`read`, `build`, `run`, `admin`), last_used_at, expires_at (nullable), revoked_at, created_at | Plaintext shown once on creation. Header `Authorization: Bearer tl_…` |
| `approval_requests` | id, workspace_id, kind (`connection.create`/`connection.reconnect`/`workflow.enable`/`action.run`/`integration.install`/`token.scope`), requested_by_token_id, payload_json (non-secret), status (`pending`/`approved`/`rejected`/`expired`), result_ref (e.g. connection id), expires_at (24 h), decided_at, created_at | The only way an agent obtains credentials or turns on a workflow |
| `audit_log` | id, workspace_id, actor (`user:<id>` or `token:<id>`), action, target_type, target_id, details_json (redacted), created_at | Append-only. Written for every mutating API call |
| `jobs` | id, type (`run.execute`/`trigger.poll`/`trigger.schedule`/`trigger.webhookCheck`/`step.test`), payload_json, dedupe_key (nullable), status (`pending`/`leased`/`done`/`dead`), attempts, max_attempts, run_at, leased_until, leased_by, last_error, created_at | Index on (status, run_at); partial unique index on dedupe_key where status != 'done' |
| `files` | id, workspace_id, name, mime_type, size, path, expires_at, created_at | Upload/download for `file` fields; 7-day TTL |

Size limits: `payload_json`, `output_json` and `input_json` are each capped at 256 KB. Larger values are truncated with `{ "__truncated": true, "preview": … }`. Runs older than `RUN_RETENTION_DAYS` (default 30) are deleted by a daily `maintenance.prune` job.

## Auth model

- `POST /api/auth/signup`, `POST /api/auth/login` and `POST /api/auth/logout` handle email and password.
- Every `/api/*` route except auth and `/api/health` requires a session. Every query is scoped to the session's workspace. Write repository functions that **take `workspaceId` as their first argument**, so scoping can't be skipped by accident.
- Until M8, a dev-only middleware auto-signs in a seeded `dev@trigloop.local` user when `NODE_ENV !== "production"`. M8 replaces it.

## REST API (all bodies validated with Zod; errors use `{ error: { code, message, details? } }`)

### Integrations (read-only, from the registry)
- `GET /api/integrations` → `IntegrationSummary[]` (id, name, description, category, icon, brandColor, trigger and action counts, auth type)
- `GET /api/integrations/:id` → full manifest with secrets-free auth (the `oauth2.*Env` names are dropped)
- `GET /api/integrations/:id/icon` → the svg file, if there is one
- `POST /api/integrations/:id/operations/:key/options` → body `{ connectionId?, inputs, search? }` → `Option[]` (runs `dynamicOptions`)

### Connections
- `GET /api/connections` (`?integrationId=`) → list. Secrets are replaced with `{ __secret: "set" }`.
- `POST /api/connections` → `{ integrationId, label, values }` → validates `values` against `auth.fields`, encrypts, saves
- `PATCH /api/connections/:id`, `DELETE /api/connections/:id`
- `POST /api/connections/:id/test` → runs `auth.test`, updates status → `{ ok, status, message }`
- `POST /api/connections/test` → tests unsaved `{ integrationId, values }`, for the dialog's Test button before saving
- `GET /api/oauth/:integrationId/start?label=&connectionId=` → 302 to the provider
- `GET /oauth/callback?code&state` → exchange, save or update the connection, then 302 to `/connections?connected=<id>`

### Workflows
- `GET /api/workflows`, `POST /api/workflows` (`{ name }` → creates an empty definition with no trigger yet; `enabled: false`)
- `GET /api/workflows/:id` → includes `webhookUrl` when the trigger is a webhook
- `PUT /api/workflows/:id` → `{ name, definition }`. Full validation: integration and operation exist, connections belong to the workspace, inputs validate against `buildZodFromFields(allowTemplates)`, and step ids are unique.
- `POST /api/workflows/:id/enable` and `/disable`. Enabling re-validates **strictly**: required fields are present and connections are status `ok`. It also initialises `trigger_state`.
- `DELETE /api/workflows/:id`
- `POST /api/workflows/:id/trigger/test` → webhook: returns the last received event, or waits up to 30 s for one (long-poll). Polling: runs the operation once and returns the first item. Schedule: returns a synthetic `{ firedAt }`.
- `POST /api/workflows/:id/steps/:stepId/test` → runs that one step through the engine with outputs from earlier steps (the last test or sample) → the `StepRun`-like result. It is **not** persisted as a run.

### Runs
- `GET /api/workflows/:id/runs?status=&cursor=` → paginated
- `GET /api/runs/:id` → run + step_runs
- `POST /api/runs/:id/redrive` → re-queue a run whose job is `dead` (resumes at `resume_step_index`)
- `POST /api/files` (multipart) → `{ fileId }`; `GET /api/files/:id`
- `POST /api/runs/:id/replay` → new run with the same trigger event and the **current** workflow version; `replay_of` set

### Ingress (no session)
- `POST|PUT /hooks/:workflowId/:secret`. Constant-time secret compare. The workflow must be enabled, otherwise 404. Optional `verify` (HMAC). Stores a `trigger_event` (dedupe by `dedupeKey` path if set), enqueues `run.execute`, and replies with the manifest's `respond` (default `200 { "accepted": true, "runId": … }`). The payload is `{ body, headers (lowercased, minus cookie/authorization), query, method, receivedAt }`.

### Meta
- `GET /api/health` → `{ ok: true, version, integrations: n }`
- `GET /api/schema/manifest.json` → JSON Schema export of `IntegrationManifestSchema`, for editor autocomplete

## Agent interface (day one, built across M4 and M10)

Design rule: **one capability surface.** The REST API is the product. The web app, the MCP server and the CLI are all clients of it. A capability added to the UI must be added to the API (and therefore to MCP and the CLI) in the same milestone. A test compares the OpenAPI operation list with the MCP tool list.

### Auth for agents
- `POST /api/tokens` (session only) → `{ name, scopes, expiresInDays? }` → returns the plaintext token once. `GET /api/tokens`, `DELETE /api/tokens/:id`.
- Scopes: `read` (list/get everything, never secrets), `build` (create/update workflows and integrations, test steps, request connections), `run` (replay runs, trigger tests), `admin` (tokens). Default for agents: `read build run`.
- Every `/api/*` route accepts a session **or** a bearer token. Rate limit tokens (default 120 req/min).

### Human-in-the-loop approvals
- `POST /api/approvals` → `{ kind, payload }` → `{ id, approveUrl, expiresAt }`. `approveUrl` is `${PUBLIC_BASE_URL}/approve/:id`, a page in `apps/web` that needs a logged-in session.
- `connection.create`: the approval page renders the manifest's `auth` form (or the OAuth button) **in the human's browser**. Secrets go straight from the browser to the API; the agent only ever sees `{ status, connectionId }`.
- `workflow.enable`: by default, enabling a workflow from a token needs approval when the workflow contains any `write` or `destructive` step. The workspace setting `agentsCanEnableWorkflows` (default `false`) can relax this.
- `GET /api/approvals/:id` lets the agent poll (or long-poll with `?wait=30`) for the decision.

### MCP server (`@trigloop/mcp`)
Tools are generated from a typed table that wraps `@trigloop/client`. Names and descriptions are written for models (say what each does, when to use it, and what to do next):

| Tool | API |
|---|---|
| `list_integrations` / `get_integration` | integrations list / detail (manifest, field specs) |
| `validate_manifest` / `create_integration` | validate a draft manifest (returns JSON-path errors) / write it to `INTEGRATIONS_DIR` and reload the registry (needs `build`; off unless `TRIGLOOP_ALLOW_AGENT_INTEGRATIONS=true`) |
| `list_connections` / `request_connection` / `test_connection` | connections list (no secrets) / create a `connection.create` approval and return its URL / test |
| `get_dynamic_options` | run `dynamicOptions` for a field |
| `create_workflow` / `get_workflow` / `update_workflow` / `delete_workflow` | workflow CRUD (definition validated exactly as in the UI) |
| `test_trigger` / `test_step` | trigger test / single-step test with prior outputs |
| `enable_workflow` / `disable_workflow` | enable (returns an approval URL unless allowed) / disable |
| `list_runs` / `get_run` / `replay_run` | runs |
| `get_approval` | approval status |

**Integration actions as tools.** Besides the platform tools above, the MCP server exposes every non-hidden action with `agent.exposeAsTool !== false` for each `ok` connection, as `<integrationId>__<operationKey>` (built by `operationToMcpTool` from doc 03). `read` tools run immediately. `write` tools run immediately for tokens with `run` scope. `destructive` tools always create a `action.run` approval first. Results are redacted like step runs.

MCP resources: `trigloop://manifest-schema` (JSON Schema), `trigloop://docs/manifest-spec` (markdown), `trigloop://integrations/{id}`. Prompts: `build_workflow`, `write_integration_from_openapi`.

### CLI (`trigloop`)
`trigloop login --url --token`, `trigloop doctor` (checks the server, token scopes and version), `trigloop integrations ls|get|validate <file>`, `trigloop workflows ls|get|apply <file.json>|enable|test`, `trigloop runs ls|get|replay`, `trigloop mcp` (runs the stdio MCP server). `--json` on every command for agent use.

### Discovery
- `GET /api/openapi.json` (generated) and `GET /api/schema/manifest.json`.
- `GET /llms.txt` on the API host and `llms.txt` on the site: what Trigloop is, how to install it (Docker), how to add the MCP server for Claude Code, Codex and Cursor, links to the OpenAPI spec, manifest spec and MCP tool list, and the rule that agents must use approval links for credentials.
