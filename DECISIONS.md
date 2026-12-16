# DECISIONS

Log one entry for each judgment call the handover spec doesn't settle, and for each contract **extension**. Never rewrite an old entry. Add a new one that supersedes it.

<!--
## #<k>: <short title> (YYYY-MM-DD, M<N>)
- Context: what the spec didn't settle
- Decision: what you chose
- Alternatives considered: …
- Contract impact: none | extended <type>.<prop> (optional, backward compatible)
-->

## #1: No expression language, ever (2026-12-16, M0)
- Context: Templates could have allowed JavaScript or JSONata-style expressions, as n8n does.
- Decision: Templates are data paths plus a fixed set of named helpers. No evaluator of any kind.
- Why: n8n's expression sandbox produced CVE-2025-68613 (CISA KEV), CVE-2026-25049 (patch bypass within a day) and CVE-2026-1470 (CVSS 9.9). Manifests may be written by LLMs, so the format must not be able to run code.
- Contract impact: none (this is the frozen rule in doc 03).

## #2: Reuse policy keeps the repo MIT (2026-12-16, M0)
- Decision: Copy only MIT/BSD/ISC/CC0 code with attribution in THIRD_PARTY_NOTICES.md. Read but don't paste Apache-2.0 code. Never copy from n8n, Pipedream, Automatisch, Windmill, Inngest server, Restate, Nango providers.yaml or Activepieces `ee/` paths. Contributions use the DCO, not a CLA, so the project can't be relicensed by one party.
- Contract impact: none.


## #3: Browser imports and field conversion (2026-12-16, M1)

- The schema package consumes the standalone path parser to validate templates without a circular dependency. Only the registry entry point imports Node filesystem APIs.
- JSON Schema uses native properties for interoperability and `x-trigloop-field` for lossless round trips. Reference expansion is limited to FieldSpec locations so examples and output schemas can contain literal references.
- The class and instance both expose `loadFromDir`. Invalid directories fail development and test loads. Production skips them.
- Contract impact is limited to the documented extension keyword.

## #4: Publish the landing page first (2026-12-16, M11 preview)

- The owner moved the homepage ahead of M2–M10 and requested direct GitHub Pages publishing without PRs or Actions. The repository CI workflow was disabled and removed. Run all checks locally and use branch publishing with a .nojekyll file. GitHub manages its own Pages deployment internally.
- Render React on the server through Astro and use a small script for clipboard and navigation interactions. The homepage requires no React hydration. Source art comes from the supplied Figma file. The social card is a static export of the rendered hero.
- The read-only form preview starts the schema renderer. The remaining M2–M3 work will supply its editable form controls. Supporting pages distinguish planned installation commands from available releases.
- Reviewed the project licence files and clarified commercial embedding and AGPL source sharing. No licence pledge was made.
- The full M11 tag remains reserved for the completed site and agent interface.

## #5: Shared components and local fonts (2026-12-16, M2)

- React 19 passes refs as props. Native controls handle simple selection and dates. Radix handles focus management in overlays and tabs.
- Use Fontsource’s Latin variable font assets with their licences under packages/ui/fonts. On Windows, a pnpm store on a different drive caused development font requests to return HTML.
- The DOM gallery covers the inventory and axe checks. jsdom cannot measure contrast, so browser verification also checks the rendered surface. The gallery route is excluded from production.

## #6: Schema rendering and policy checks (2026-12-16, M3)

- One controlled form uses React Hook Form, the shared Zod schema and a field registry. The read-only view uses the same fields. The context accepts optional file uploads, dynamic-field loading and paged option results. Plain arrays still work.
- Use a mocked API backed by Vite’s development-only manifest imports in the gallery. Production does not include the gallery.
- The policy gate parses TS and JSX with TypeScript and checks Astro templates for raw controls. Components with capitalized names remain valid.

## #7: Storage and draft validation (2026-12-16, M4)

- Save incomplete drafts with validation of supplied inputs. Activation checks all visible required fields and connection status. Editing an enabled workflow requires disabling it first so an edit cannot bypass approval or leave a remote subscription behind.
- Encrypt manual webhook signing secrets in trigger_state. Return a saved marker in the definition, and withhold webhook URLs from bearer-token responses. Use metadata-only audit rows and generic transport errors to avoid collecting credentials.
- Generate development secrets once in the ignored .data directory. Production always requires explicit keys. Bind the mock service to loopback.
- OpenAPI operation metadata carries a required scope. Credential and token management require a human session. Only the development bootstrap grants an implicit local session pending M8.
- HTTP connection checks and option requests share an initial request implementation with the next milestone.

## #8: Resume, pagination and test outputs (2026-12-16, M5)

- Commit a completed step and the next pointer in the same lease-checked transaction. Defer the existing job for delays and long Retry-After values to preserve the deduplication key. Reuse the original attempt and idempotency key after a crash during a retry-safe call.
- Never follow a pagination link to a new origin. Bound responses to 10 MiB before parsing. Treat binary downloads and attachments as workspace file references.
- Keep the last test output in a bounded one-hour memory cache keyed by the workflow and its preceding definition, so configuring the next step does not discard earlier tests. A process restart falls back to manifest samples.
- Agents may test reads and run authorized writes. Destructive tests require approval. Agents can replay only enabled workflows, so replay cannot be used to bypass activation.

## #9: Trigger lifecycle (2026-12-16, M6)

- Keep the webhook URL unavailable for event ingestion until activation. GET challenge handshakes also work during registration. Authenticate the original bytes before recording a payload, and strip cookies, authorization and signature headers.
- Save provider subscription identifiers alongside the encrypted signing secret. Cancel the lease of each trigger job on disable and check the current workflow version again after network requests.
- Fire once for a missed schedule and calculate the next occurrence from the current time. For polling, use chronological order for first-run selection, downstream execution and the last-value cursor. Track the dedupe high-water mark separately from an optional provider cursor.
- A webhook test can wait up to 30 seconds for the latest event. Accept a shorter wait for clients that only need a recent sample.

## #10: Editor state and run navigation (2026-12-16, M7)

- Choose both the integration and operation before adding a step to the saved draft. Serialize saves, debounce by one second, and flush changes before a test, navigation to run history, or activation. Guard against leaving a page with unsaved edits.
- The global Runs link opens the most recently updated workflow with a workflow selector. The workflow-specific route preserves cursor pagination. Ask before replaying since replay may repeat writes.
- Resolve dynamic form fields through a scoped read operation. Treat a webhook verification field as a secret in configuration, based on the manifest's verification descriptor.
- Run the browser smoke against the local development processes and the mock service. Keep production E2E and the new integration proof in M9.

## #11: Accounts and OAuth (2026-12-16, M8)

- Replace all implicit sessions, including test fixtures, with real signup or login. Hash passwords with Argon2id, sign a random cookie, store only its digest and expire it after 30 days. Reject cross-site mutations from browsers.
- Keep the offline OAuth provider manifest under fixtures. Require HTTPS except for local loopback tests. Use PKCE unless the provider explicitly opts out. Bind single-use authorization state to its workspace and limit redirects to local product pages.
- Seed a disabled demo from fixtures/demo.json. Use TRIGLOOP_SEED_PASSWORD if set, otherwise generate the initial password once in DATA_DIR/seed-password with restrictive permissions. Re-running the seed preserves existing passwords and workflows.

## #12: Packaging and browser proof (2026-12-16, M9)

- Run the compiled API and worker entry points with the tsx loader for workspace package exports. The API serves only the built web assets and SPA fallback. Reserve API, webhook, OAuth and MCP paths from that fallback.
- Use a local-only Compose bootstrap with persistent data and integrations volumes, a generated encryption key and seed password, and the mock service. Production outside this bootstrap still requires explicit secrets.
- Exercise a separate test instance on loopback with a temporary database and integration directory. Compare source diffs before and after the new manifest proof. The proof tolerates pre-existing workspace edits.
- Defer sign-in form validation messages until the first submit. The shared renderer retains its default immediate validation elsewhere.
- Docker Compose configuration validated. The Docker Desktop Linux engine was unavailable on this host, including for docker build --check. Neither a container build nor a Compose boot is claimed.

## #13: Agent surface and approvals (2026-12-16, M10)

- Generate client types and operation dispatch metadata by fetching the live OpenAPI endpoint from a temporary, authenticated Fastify instance. The CLI and both MCP transports share the operation table. Regenerate with pnpm generate:client.
- Use stateless MCP Streamable HTTP with JSON responses. Dispatch through the same Fastify auth and workspace checks as remote clients. Require a bearer token. Browser-only actions, ingress, binary transports and public discovery have explicit parity-test exceptions.
- Group available accounts under one tool per integration action. Include the connection ID as an enum when connected, and require a selection if more than one is available. No-auth actions are immediately discoverable.
- Bind enable decisions to the reviewed workflow version. A request expires after 24 hours, cannot be reused and cannot be approved with a revoked token. Keep destructive actions behind approval even if ordinary activation is allowed. Only the browser sees the review payload.
- Install new IDs only. The registry is instance-wide as specified. Workers check the directory timestamp before executing jobs. Approvers must review new endpoints and credential bindings before installation.
- Use the workspace MCP and CLI builds for setup. Publishing packages to an external package registry is outside this deployment.

## #14: Generated site and local release checks (2026-12-16, M11)

- Publish the static output directly to gh-pages as recorded in #4. The product runs on the owner's own server. No user credentials or product database are part of this site.
- Use the source checkout's Docker Compose and pnpm commands because neither a public container image nor an npm release was published. Clarify that local run history remains on the host and that HTTP actions can send data to connected services.
- Export the platform tool metadata separately from the MCP server. The agent reference and both plain-text guides import this table at build time. Account-specific tools are discovered on the user's instance.
- Extend Drawer with an optional inline display mode for the server-rendered product preview. The default modal still uses the same focus trap. Reuse the read-only form and the shipped manifest.
- Validate comparison records through the Astro content collection schema. Render maintained Markdown and the frozen manifest reference into static pages. Check for links, headings, FAQ parity, layout, keyboard navigation and mobile Lighthouse budgets locally. Use local font preloads to avoid shifting text.
- Reviewed the project licence files and n8n documentation on exports and Git environments on 2026-12-16. Link the source material from the relevant comparisons.

## #15: Windows API development watcher (2026-12-16, M11)

- After installing the MCP dependencies, the tsx watch process could remain running on Windows without opening the API port. Starting the same server with Node's watch mode and the tsx import hook responded to /api/health. Use the Node watcher for the API. Production entry points and the REST contract are unchanged.
