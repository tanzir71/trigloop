# 07: Milestones

Build these in order. A milestone counts as **done** only when every criterion below passes **and** the full gate passes:

```
pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm check:no-bespoke
```

When it's done: update `PROGRESS.md`, commit `M<N>: <title>`, tag `m<N>`, and `git push origin main --follow-tags`. Then go straight on to the next milestone.

> `check:no-bespoke` and `validate:integrations` may be stubs that exit 0 until the milestone that implements them (M3 and M1). Their *script names* exist from M0.

---

## M0: Repository bootstrap

**Scope**
- Create the **public** GitHub repo `trigloop` and push the initial commit to `main` (see `08-git-and-delivery.md`).
- pnpm workspace + Turborepo, with all packages and apps from `02-architecture.md` created as empty, buildable stubs.
- Shared `tsconfig.base.json` (strict), ESLint (flat config) + Prettier, Vitest workspace config.
- Root scripts: `dev`, `lint`, `typecheck`, `test`, `build`, `check:no-bespoke`, `validate:integrations`, `e2e`.
- GitHub Actions `ci.yml` runs the full gate on push to `main`.
- `AGENTS.md` at the root. The handover docs go in `docs/handover/`. Add `PROGRESS.md`, `DECISIONS.md`, `README.md` (what it is and how to run it), `.env.example`, `.gitignore` and an **MIT** `LICENSE` (copyright "Trigloop contributors").
- Copy each `handover/examples/integrations/<id>.json` → `integrations/<id>/manifest.json` (the filename is the manifest `id`).

- `DECISIONS.md` entry #1: "No expression language, ever" with the n8n CVE evidence from doc 03. Entry #2: the reuse policy below.
- `THIRD_PARTY_NOTICES.md` (empty table: package/source, licence, what was used) and `CONTRIBUTING.md` using the **DCO** (`Signed-off-by`), not a CLA.

**Acceptance**
- A fresh clone passes `pnpm install && pnpm lint && pnpm typecheck && pnpm test && pnpm build`.
- CI is green on the `m0` commit. If Actions isn't available, record that in DECISIONS.md and continue.

---

## M1: Schema core (`@trigloop/schema`, `@trigloop/templating`)

**Scope**
- Zod implementations of every type in `03-integration-manifest.md`: manifest, AuthSpec, FieldSpec, Condition, TriggerSpec, ActionSpec, HttpOperation and WorkflowDefinition.
- The semantic validator (rules 1–9), with readable errors that carry a JSON pointer.
- `IntegrationRegistry`: `loadFromDir`, `list`, `get(id)`, `getOperation(id, key)`.
- `buildZodFromFields(fields, { allowTemplates })` lives in `schema`, because the API and the engine use it too.
- Templating: `parseTemplate`, `resolveTemplates(value, scope)` (deep), the helpers, `listTokenPaths(sample)`, and prototype-pollution guards.
- `scripts/validate-integrations.ts` is wired to `pnpm validate:integrations`. JSON Schema is exported to `packages/schema/dist/manifest.schema.json`.

- All manifest extensions in doc 03: `definitions` + `$ref` inlining, `session` auth, `expect`, OAuth2 extras, `resource` / `file` / `dynamic` field types, `dynamicFields`, search/paging on `dynamicOptions`, `paginate`, `idempotencyKeyHeader`, `retry`, `rateLimit`, `provenance`, `agent` metadata, webhook `subscribe` / `challenge`, polling `dedupe` / `cursor` / `firstRun`, and multipart bodies.
- Validator rules 10–14.
- `fieldSpecToJsonSchema`, `jsonSchemaToFieldSpec` and `operationToMcpTool`.

**Acceptance**
- Every seed manifest validates **unchanged**.
- A table-driven test has at least 25 invalid-manifest fixtures. Each one fails with the expected pointer and message.
- Templating tests cover typed whole-token output, string interpolation, every helper, missing paths with warnings, bracket paths, and rejected `__proto__`.
- `buildZodFromFields` tests cover every FieldType, required/optional, `visibleWhen` not affecting the schema, and `allowTemplates` true vs false.
- Round-trip tests: `jsonSchemaToFieldSpec(fieldSpecToJsonSchema(f))` equals `f` for every seed manifest's fields (types without a JSON Schema equivalent are covered by `x-trigloop-*` keywords).
- Negative fixtures for rules 10–14 each fail with the expected JSON pointer.
- The GitHub manifest's `$ref` fields are inlined identically in the trigger and the action.

---

## M2: UI primitives (`@trigloop/ui`)

**Scope**
- Tokens (light and dark) and every primitive in the inventory in `04-ui-primitives-and-renderer.md`.
- The `apps/web` shell: TanStack Router, `SideNav` layout, theme toggle, and the `/__gallery` route showing every primitive in every state (default, disabled, error, loading, empty).

**Acceptance**
- Each primitive has at least one render test. The interactive ones (Select, Combobox, Dialog, Drawer, Tabs, RepeatableList, CopyButton) have keyboard-interaction tests.
- `axe` (vitest-axe) finds no violations on the gallery page.
- `packages/ui` has no imports from `@trigloop/schema`. A lint rule enforces this.

---

## M3: Schema renderer (`@trigloop/schema-form`)

**Scope**
- `SchemaForm`, the field registry for all 14 FieldTypes, `ConditionBuilder`, `TokenPicker`, `DataInspector`, `buildTokenCatalog`, and the markdown-lite helpText renderer.
- `visibleWhen`, `dependsOn` refetching, the `dynamicOptions` bridge through `context.loadOptions`, and the secret placeholder behaviour.
- The gallery section **"Manifests"** loads every seed manifest (through a mocked API) and renders its auth form and every operation's input form.
- Implement the real `scripts/check-no-bespoke.ts`, covering all three rules.

- Renderers for `resource` (tabs per mode; URL mode extracts the id with `urlPattern`), `file` (upload to `/api/files` or token), `dynamic` (fetches the sub-form, re-renders when `dependsOn` changes) and paged, searchable dynamic options (debounced search, "Load more").

**Acceptance**
- Tests: each FieldType renders and round-trips its value. visibleWhen hides fields and drops their values. A dependsOn change triggers `loadOptions`. A token inserted from TokenPicker lands at the cursor. An unknown type renders an Alert. A required-field error shows inside `Field`.
- The gallery renders all seed manifests with no console errors (the test asserts this).
- `check:no-bespoke` fails a deliberately violating fixture in its own test and passes on the repo.
- Gallery stories for the three new field types, and a test that a resource field accepts a pasted GitHub URL and stores the parsed `owner/name` id.

---

## M4: Persistence and API

**Scope**
- `@trigloop/db`: the Drizzle schema for every table in `05-data-model-and-api.md`, migrations, workspace-scoped repositories, `crypto.ts`, the queue, and redaction.
- `apps/api`: Fastify with zod type provider, config loading, the registry at startup, and every **Integrations**, **Connections** (excluding OAuth) and **Workflows** CRUD route, plus enable/disable validation and Meta. Dev auto-login middleware.
- **Agent-ready from here on:** the `api_tokens` and `audit_log` tables, bearer-token auth with scopes alongside the session, an audit entry for every mutating call, and a generated `GET /api/openapi.json` (`@fastify/swagger` from the Zod schemas) with an `operationId` and description on every route.
- `apps/mock-service` with all the endpoints in `06-execution-engine.md` except OAuth.

- The `Queue` interface with the SQLite implementation from doc 06 (`busy_timeout`, `BEGIN IMMEDIATE`, `dedupe_key`, `leased_by` guards, `redrive`), the `files` table and routes, and the new mock-service endpoints.

**Acceptance**
- API integration tests (Fastify `inject` + temp SQLite file):
  - integrations list and detail, with no `*Env` names leaked;
  - connection create with mockcrm values → GET shows `{__secret:"set"}`, and the raw DB row has no plaintext secret;
  - connection test against the mock service passes, and fails with a wrong key;
  - workflow PUT rejects an unknown integration, an unknown operation, a foreign connection and invalid inputs; enable rejects missing required fields.
- The queue has a concurrency test: 2 workers and 50 jobs run each job exactly once.
- `/api/openapi.json` validates as OpenAPI 3.1 and lists every route. A token without `build` scope gets 403 on `PUT /api/workflows/:id`, and the call is not audited as a success.
- Enqueuing the same `dedupeKey` twice yields one job. A worker whose lease expired can't complete a job another worker has since leased.

---

## M5: Execution engine and worker

**Scope**
- `@trigloop/engine`: `executeOperation`, the declarative HTTP executor, auth appliers (apiKey, bearer, basic), every builtin (filter, formatter, delay, http.request), retry classification and redaction.
- `apps/worker`: the job loop, `run.execute` with snapshot, resume-after-crash, in-step retries, delay re-enqueue, the reaper, graceful shutdown and `maintenance.prune`.
- Run routes: list, detail, replay. The step test route `POST /api/workflows/:id/steps/:stepId/test`.

- Engine features from doc 06: `running` step_run written before each call, idempotency keys, resume pointer, long Retry-After re-enqueue, pagination, `expect`, per-connection rate limits, session auth, multipart/file handling, and `POST /api/runs/:id/redrive`.

**Acceptance**
- Engine tests against the mock service:
  - an http action creates a contact, and its output mapping works;
  - the filter stops the run with status `filtered`;
  - the formatter transforms work;
  - `flaky?failTimes=2` succeeds on attempt 3, and `failTimes=5` fails with the error recorded;
  - a secret echoed by `/echo` is redacted in every stored column;
  - delay re-enqueues with a future `run_at` and resumes at the right step;
  - killing a worker mid-run (simulated) followed by the reaper means the run resumes without re-running steps that succeeded;
  - replay creates a new run with `replay_of`.
- Crash test: kill the worker after the HTTP call but before the step_run update. For `create_contact` (idempotent with a key) the retry produces **one** contact; for a non-idempotent op the run ends `failed` with the step `unknown`.
- Pagination test against `/contacts` with 3 pages; `expect` test against `/me` with a wrong key; `/ratelimited` is retried after `Retry-After`.

---

## M6: Triggers

**Scope**
- Webhook ingress (secret check, optional HMAC verify, dedupe, configurable respond), the schedule trigger lifecycle, and the polling trigger with prime/cursor/dedupe/order.
- `POST /api/workflows/:id/trigger/test` for all three kinds (webhook long-poll).
- Enable and disable wire up and tear down trigger jobs. Stale jobs become no-ops.

- Webhook `subscribe` lifecycle (create on enable, delete on disable, daily `check`, `renew`), `challenge` handshakes, and polling `dedupe.strategy`, `cursor` and `firstRun`.

**Acceptance**
- An end-to-end test (API + in-process worker + mock service): POST to the webhook URL produces a run, the run succeeds, and the steps are recorded.
- Sending the same `dedupeKey` twice gives one run.
- With a fake clock, a cron `*/5 * * * *` fires at the right times. After disable, no more fires happen.
- Polling: priming creates 0 runs. Adding 2 contacts on the mock and ticking creates 2 runs, oldest first. Ticking again creates 0.
- A wrong webhook secret gets 404. A bad HMAC gets 401.
- Enabling a workflow with MockCRM "Contact created (instant)" registers a hook in the mock; creating a contact runs the workflow with a valid signature; disabling removes the hook.
- Polling with `timestamp` strategy and `firstRun: emitNone` starts no runs on enable and exactly one run per new contact afterwards.

---

## M7: Generic web app

**Scope**
- Every route in the "Generic pages" table of `04-ui-primitives-and-renderer.md`, wired to the API with TanStack Query: catalog, integration detail, connections + ConnectionDialog (non-OAuth), workflows list, the **workflow editor** (Stepper, Drawer, Setup/Configure/Test tabs, TokenPicker fed by the trigger test output and step test outputs or samples, webhook URL copy, enable toggle with validation errors shown inline), the runs list, run detail with DataInspector, and replay.
- Auto-save editor changes with a 1 s debounce through `PUT`, with a "Saved / Saving… / Error" indicator.
- Empty, loading and error states on every page, using the primitives.

**Acceptance**
- Component and route tests with MSW: the catalog search filters, the ConnectionDialog renders fields from the manifest and tests and saves, the editor adds a step and configures it, and a token inserts. Run detail renders a failed step's error.
- `check:no-bespoke` passes, with no route file over 250 lines.
- Manual smoke test, recorded in PROGRESS.md: the demo journey from `01-product-brief.md` works in `pnpm dev`.

---

## M8: Accounts and generic OAuth2

**Scope**
- Signup, login and logout pages (primitives + SchemaForm with a local FieldSpec list, which shows the renderer isn't only for integrations), sessions, and route guards. Remove dev auto-login, but keep a `pnpm seed` that creates the dev user and a demo workflow.
- Generic OAuth2: the start route, PKCE, state, callback, token storage, refresh in the engine, reconnect, and the ConnectionDialog's OAuth button (driven only by `auth.type === "oauth2"`).
- Add an `integrations/mockoauth/manifest.json` that uses the mock-service OAuth provider. Put it in the test fixtures dir if you prefer not to ship it.

- Implement OAuth2 with **`oauth4webapi`** (MIT), including `tokenRequestAuth`, `refreshUrl`, `tokenParams` and `accountInfo`.

**Acceptance**
- Workspace isolation test: user A can't read, update or delete user B's connections, workflows or runs (404).
- An OAuth2 end-to-end test against the mock provider: start → authorize → callback → connection saved → an action call carries the bearer → an expired token is refreshed and persisted.
- Session cookie flags: httpOnly, sameSite=lax, and secure in production.

---

## M9: Hardening, E2E and the "add an integration" proof

**Scope**
- Playwright E2E for the full demo journey (the webhook → filter → formatter → HTTP POST to mock → run visible in the UI), running against a built app.
- **Extensibility proof test:** the test copies a brand-new manifest (`fixtures/new-integration/manifest.json`, a fictional "Notely" notes API that targets the mock service `/echo`) into a temp `INTEGRATIONS_DIR` and boots the API. It then asserts that the catalog lists it, its connection form renders, a workflow using its action runs, and **no file under `apps/` or `packages/` changed** (git diff is empty).
- Production build: the API serves `apps/web/dist`, there is one `Dockerfile` (multi-stage, runs api + worker via a small process runner or two CMD targets), and a `docker-compose.yml` with a volume for SQLite.
- Write the README in full: quickstart, the architecture diagram (mermaid), **"How to add an integration"** (manifest walkthrough), and a FieldType reference table.
- A final pass on `DECISIONS.md` and the known-gaps list in `PROGRESS.md`.

**Acceptance**
- `pnpm e2e` passes headless.
- The extensibility proof passes.
- `docker compose up` brings the app up on :4000 with the seed user. If Docker isn't available in the build environment, validate the Dockerfile with `docker build --check`, or record that it can't be validated.
- The whole test suite runs in under 2 minutes, excluding E2E.

---

## M10: Agent interface (`@trigloop/client`, `@trigloop/mcp`, `apps/cli`)

**Scope**
- `@trigloop/client`: a typed REST client generated from `/api/openapi.json` (e.g. `openapi-typescript` + `openapi-fetch`).
- `approval_requests` and the `/approve/:id` page in `apps/web` (generic: the connection approval renders the manifest's auth form with SchemaForm; the enable approval shows the workflow summary). API routes for approvals. Workspace setting `agentsCanEnableWorkflows`.
- `@trigloop/mcp`: every tool, resource and prompt in doc 05 § Agent interface, over stdio (`npx @trigloop/mcp --url --token`) and streamable HTTP mounted at `/mcp` on the API. Tool descriptions are written for models.
- `apps/cli` (`trigloop`): the commands in doc 05, all with `--json`.
- Settings → **API tokens** page in `apps/web` (create with scopes, copy once, revoke, last used) and an **Audit log** page (filter by actor).
- `GET /llms.txt` on the API. README "Use Trigloop with an AI agent" section with copy-paste setup for Claude Code, Codex and Cursor.

- Integration actions as MCP tools per connection (doc 05), with `destructive` actions gated by an `action.run` approval and `integration.install` approvals for agent-written manifests when `TRIGLOOP_ALLOW_AGENT_INTEGRATIONS` is off.

**Acceptance**
- **Parity test:** every OpenAPI operation except auth, ingress and OAuth callback is reachable through an MCP tool (or listed in an explicit, commented allow-list).
- **Agent E2E test** (MCP client from `@modelcontextprotocol/sdk` against a built server, no LLM): list integrations → create the demo workflow → `test_step` each step → `request_connection` (the test plays the human: opens the approval URL with a session and submits the mock key) → `enable_workflow` returns an approval URL → approve → POST to the webhook → `get_run` shows success.
- A token with only `read` gets 403 on every mutating tool. A revoked token gets 401.
- No secret appears in any MCP tool result, CLI output or audit log entry (asserted by scanning outputs for the mock key).
- `trigloop workflows apply demo.json && trigloop workflows test <id> --json` works against the dev server.
- An agent writes a new manifest for a mock endpoint, `validate_manifest` returns JSON-pointer errors for a broken draft, and the fixed draft installs after approval and appears as a tool.
- Calling `mockcrm__delete_contact` returns an approval URL instead of deleting.

---

## M11: Marketing site, subpages and GitHub Pages (`apps/site`)

**Scope**
- Build the homepage and every subpage in `09-brand-seo-and-landing-page.md` (`/`, `/compare/<slug>` ×5, `/integrations` + `/integrations/<id>`, `/agents`, `/docs/*`) as an Astro static site. Match the Figma frames (references: `docs/handover/assets/landing-page-1440.png` and `page-*.png`) using `@trigloop/ui` primitives and tokens. Add the `Logo`, `Accordion` and `FeatureCard` primitives, plus the Button `inverse` and `onDark` variants, each with gallery entries.
- Build the hero product mockup from real components (StepCard / Stepper, Drawer, SchemaForm in read-only mode fed by the `mockcrm` manifest). It must not be an image.
- Add the SEO layer: title, meta, canonical, OG/Twitter tags, OG image, JSON-LD (`Organization`, `SoftwareApplication`, `FAQPage`), `sitemap.xml` and `robots.txt`.
- Generate `/compare/<slug>` pages from `src/content/compare/*.json` with one template. Seed `zapier-alternative`, `make-alternative`, `n8n-alternative`, `ifttt-alternative`, `automatisch-alternative`, `open-source-automation-licenses` and `n8n-git-without-business-plan`, with accurate and neutral copy, an honest "when they fit better" section and a `lastReviewed` date.
- Generate `/integrations` from the manifests, the `/agents` MCP tools table from `@trigloop/mcp`, and `llms.txt` / `llms-full.txt`.
- **Deploy to GitHub Pages** at `https://tanzir71.github.io/trigloop/` with `.github/workflows/pages.yml` (base path `/trigloop`). Enable Pages with `gh api -X POST repos/{owner}/trigloop/pages -f build_type=workflow` if it isn't enabled; if that fails, record it in DECISIONS and continue.
- Render `/docs/manifest-spec` from the manifest spec markdown and link the exported JSON Schema.
- Implement the responsive rules for 1280+, 768–1279 and under 768.

**Acceptance**
- `pnpm site:build` outputs static HTML. With JS disabled, `/` still shows all content, including FAQ answers in `<details>`.
- A Playwright visual check at 1440 × 900 and 375 × 812 (screenshots saved to `apps/site/test-results/`) shows no overflow, overlap or clipped text. The 1440 render follows the section order and copy of the Figma export.
- Lighthouse CI on `/` (mobile preset) scores at least 95 for Performance, Accessibility, Best Practices and SEO, with LCP < 2.0 s, CLS < 0.05 and under 50 KB of JS.
- The JSON-LD parses, a test asserts the three schema types and that the FAQ entries match the visible FAQ, and the sitemap lists every page.
- A link checker (e.g. `linkinator` on the built output) finds no broken internal links under the `/trigloop` base, and the footer credit links to `https://tanziro.com`.
- Cards that share a row have equal heights at 1440 and 1024 (Playwright asserts equal bounding-box heights per row).
- The Pages workflow succeeds and `https://tanzir71.github.io/trigloop/` returns 200 (or the blocker is recorded).
- There is exactly one `<h1>` per page, and the homepage `<title>` and H1 match doc 09 verbatim.
- The site imports UI only from `@trigloop/ui`. `check:no-bespoke` rule 2 (no raw Radix or raw form controls) also covers `apps/site/src`.

---

## After the MVP (not part of this build; listed so the contracts leave room)

- **M12: Importers.** `trigloop import openapi <spec|apis.guru id>` and `trigloop import activepieces <piece>` generate **draft** manifests (with `provenance`) that a human or agent completes; `validate:integrations` gates them. Activepieces piece metadata is MIT (never read from `ee/` folders); APIs.guru is CC0. Runtime execution of Activepieces code is explicitly rejected (it breaks "integrations are data" and couples Trigloop to their release cycle).
- **M13: `core.mcp` integration.** Call tools on any remote MCP server as workflow steps, using `dynamicFields` with `format: "jsonSchema"` for tool arguments.
- **M14: Postgres.** A pg-boss `Queue` implementation and a Postgres Drizzle target for multi-host deployments.
- **Later:** a sandboxed code step for multi-request auth (e.g. GitHub App JWTs), branching, and an embed SDK.

