# 02: Architecture

## Stack (decided; do not re-litigate)

| Concern | Choice | Why |
|---|---|---|
| Language | TypeScript (strict), Node 22 LTS | One language from schema through API to UI |
| Monorepo | pnpm workspaces + Turborepo | Shared packages, cached task graph |
| Schemas | **Zod**, plus `zod-to-json-schema` for export | One runtime and type source for manifests, API payloads and workflow definitions |
| API | Fastify 5 + `fastify-type-provider-zod` | Fast, schema-first routes |
| DB | **SQLite** through Drizzle ORM (`better-sqlite3`), WAL mode | Zero infra for an MVP. Drizzle keeps a later Postgres move cheap. |
| Job queue | A `Queue` interface; the MVP implementation is a `jobs` table with lease, heartbeat, backoff, dedupe keys and redrive, polled by the worker | No Redis or Postgres needed. pg-boss (MIT) is the named Postgres upgrade. Full engines (Temporal, Trigger.dev, Windmill, Inngest) were rejected: heavy infra or incompatible licences. |
| OAuth2 client | `oauth4webapi` (MIT, zero deps, OpenID-certified) | No hand-rolled PKCE/state handling |
| Web | React 19 + Vite + TanStack Router + TanStack Query | SPA served by the API in production |
| Styling | Tailwind CSS v4 with CSS-variable design tokens | Primitives own all styling |
| Headless behaviour | Radix UI primitives, **wrapped only inside `packages/ui`** | Accessibility without bespoke widgets |
| Forms | `react-hook-form` + zod resolver, driven by `@trigloop/schema-form` | One form engine for every manifest |
| Templating | Our own small resolver, `{{ path }}` with helpers | Small, sandboxed, no `eval` |
| Cron | `cron-parser` | Next-fire computation for schedule triggers |
| Crypto | Node `crypto` AES-256-GCM; `argon2` for passwords | |
| Tests | Vitest, Testing Library, Playwright (E2E, M9) | |
| Agent interface | `@modelcontextprotocol/sdk` (MIT) for the MCP server (stdio + streamable HTTP); OpenAPI generated from the Zod routes (`@fastify/swagger`); a thin `trigloop` CLI (`commander`) over the same REST client | Agents get exactly the capabilities of the UI, from one source of truth |
| Marketing site | **Astro** (static output) + React islands using `@trigloop/ui` | Pre-rendered HTML for SEO, and the same primitives as the app (doc 09) |
| CI | GitHub Actions: install → lint → typecheck → test → build → no-bespoke; `pages.yml` deploys `apps/site` to GitHub Pages | |

## Monorepo layout

```
trigloop/
├─ AGENTS.md  PROGRESS.md  DECISIONS.md  README.md
├─ docs/handover/            # this brief, copied in at M0
├─ integrations/             # one folder per integration (manifests only, plus optional icon.svg)
│  ├─ core.webhook/manifest.json
│  ├─ core.schedule/manifest.json
│  ├─ core.http/manifest.json
│  ├─ core.filter/manifest.json
│  ├─ core.formatter/manifest.json
│  ├─ core.delay/manifest.json
│  ├─ github/manifest.json
│  └─ mockcrm/manifest.json  # talks to apps/mock-service, used by tests and the demo
├─ packages/
│  ├─ schema/        # @trigloop/schema: Zod contracts, manifest registry, validation, JSON Schema export
│  ├─ templating/    # @trigloop/templating: {{ }} resolver, token path catalog from sample output
│  ├─ ui/            # @trigloop/ui: design tokens and primitives (the ONLY place with raw styling)
│  ├─ schema-form/   # @trigloop/schema-form: SchemaForm, field registry, DataInspector, TokenPicker
│  ├─ client/      # @trigloop/client: typed REST client generated from the OpenAPI spec (used by mcp, cli, site)
│  ├─ mcp/         # @trigloop/mcp: MCP server exposing every API capability as tools (stdio + HTTP)
│  ├─ engine/        # @trigloop/engine: step executor, HTTP operation runner, built-ins, auth appliers
│  └─ db/            # @trigloop/db: Drizzle schema, migrations, repositories, crypto helpers
├─ apps/
│  ├─ api/           # Fastify HTTP API, webhook ingress, OAuth callback, serves web build in prod
│  ├─ worker/        # job loop: runs, polling ticks, schedule ticks
│  ├─ web/           # React SPA: generic pages only
│  ├─ mock-service/  # fake third-party API ("MockCRM") for tests and demo
│  ├─ cli/           # `trigloop` CLI (install check, login with token, workflows, runs, validate manifests)
│  └─ site/          # Astro static site on GitHub Pages (/, /compare/*, /integrations, /agents, /docs/*, llms.txt), M11
├─ scripts/
│  ├─ check-no-bespoke.ts
│  └─ validate-integrations.ts
└─ .github/workflows/ci.yml
```

## Dependency direction (enforce with ESLint `import/no-restricted-paths` or `dependency-cruiser`)

```
schema ← templating ← engine ← worker
schema ← db ← api
schema ← ui? (NO: ui knows nothing about manifests)
ui ← schema-form → schema, templating
schema-form ← web → (api over HTTP only)
```

- `packages/ui` has **no** dependency on `schema`. It is a pure design system.
- `packages/schema-form` is the **only** bridge between manifests and primitives.
- `apps/web` never imports `engine` or `db`.
- `packages/mcp` and `apps/cli` talk to the API **only over HTTP** through `@trigloop/client`. They never import `db` or `engine`, so agents can't bypass validation, scoping, approvals or the audit log.

## Runtime processes

| Process | Port | Role |
|---|---|---|
| `api` | 4000 | REST under `/api/*`, webhook ingress `POST /hooks/:workflowId/:secret`, OAuth `/oauth/callback`. Serves `apps/web/dist` in production. |
| `worker` | none | Polls `jobs` and runs `run.execute`, `trigger.poll` and `trigger.schedule` jobs. Several workers can run safely. |
| `web` (dev) | 5173 | Vite dev server that proxies `/api` and `/hooks` to 4000 |
| `mcp` (optional) | 4000 `/mcp` | Streamable-HTTP MCP endpoint mounted on the API (auth by API token). `npx @trigloop/mcp --url …` runs the same server over stdio for local agents. |
| `mock-service` | 4100 | MockCRM: `/contacts` (list, create), `/echo`, auth checks, a flaky endpoint for retry tests |

Each process reads config from env through one zod-validated `config.ts`. The variables are `DATABASE_URL` (a SQLite file path), `TRIGLOOP_ENCRYPTION_KEY` (32 bytes, base64), `PUBLIC_BASE_URL`, `SESSION_SECRET` and `INTEGRATIONS_DIR`. `.env.example` lists them all. `pnpm dev` generates a dev key if none is set.

## Integration loading

At startup, the API and the worker each load `INTEGRATIONS_DIR/*/manifest.json`. They validate every manifest with `IntegrationManifestSchema` and build an in-memory `IntegrationRegistry`. An invalid manifest **fails startup** in dev and test. In production the process logs the error and skips that manifest. The web app never reads manifests from disk. It fetches them from `GET /api/integrations`.
