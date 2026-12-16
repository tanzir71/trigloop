# Trigloop

[Website](https://tanzir71.github.io/trigloop/) · [Manifest contract](docs/handover/03-integration-manifest.md) · [API](docs/handover/05-data-model-and-api.md) · [Build progress](PROGRESS.md)

Self-hosted workflow automation under the [MIT license](LICENSE). A trigger starts an ordered list of actions. The run log records inputs, outputs and retries. One JSON manifest defines each integration for the editor and API.

## Quickstart

Clone this repository and run the following commands from its root with Node.js 22 or newer and pnpm 10.

```sh
pnpm install --frozen-lockfile
pnpm seed
pnpm dev
```

Open [localhost:5173](http://localhost:5173). Create an account or sign in as `dev@trigloop.local` with the password generated in `.data/seed-password`. To set that password yourself, supply `TRIGLOOP_SEED_PASSWORD` before the first seed. A later seed leaves the password alone.

Open **Webhook demo**, enable it and copy its webhook URL. In another terminal, replace the placeholder below with the copied URL. Keep this URL private.

```sh
curl -X POST '<webhook-url>' -H 'Content-Type: application/json' \
  -d '{"name":"Ada Lovelace","email":"ada@example.com"}'
```

Open **Run history**, select the run and expand **Make a request**. The local echo service receives `ADA LOVELACE`. Try a different email domain to see the filter stop the run. For a connection example, choose MockCRM on the Integrations page. The offline simulator accepts `test-key`.

### Docker Compose

```sh
docker compose up --build -d
docker compose exec trigloop cat /data/seed-password
```

Open [localhost:4000](http://localhost:4000). The local Compose profile binds to loopback, starts the seeded demo and mock service, and stores the database and keys in a named volume. The second command displays the initial password in your terminal. Skip it when supplying your own seed password. Use `docker compose down` to stop the services and keep the volumes.

### Configuration

See [.env.example](.env.example). Development creates local keys under `.data`. For an independent production install, set a stable `TRIGLOOP_ENCRYPTION_KEY` (32 random bytes encoded in base64), a separate `SESSION_SECRET` of at least 32 characters, and `PUBLIC_BASE_URL` with your external HTTPS origin. Set `DATA_DIR`, `DATABASE_URL` and `INTEGRATIONS_DIR` to persistent locations. Run `pnpm build` and `pnpm start`. Set provider credentials through the variables named in its manifest. Register `<PUBLIC_BASE_URL>/oauth/callback` with the provider.

Keep backups of the SQLite database, integration directory, files and the corresponding encryption key. Use a secret store for deployment keys. The local Docker bootstrap writes keys to the data volume for convenience. Disable bootstrap and the mock service on a public host. Production session cookies require HTTPS outside localhost. Limit outbound network access to trusted destinations before allowing other users to build HTTP steps.

## Architecture

```mermaid
flowchart LR
  UI[React editor] --> API[Fastify REST API]
  Agents[Agent clients] --> API
  Hooks[Webhook requests] --> API
  API --> DB[(SQLite WAL)]
  JSON[Integration manifests] --> API
  JSON --> Engine
  DB <-->|leased jobs and run log| Worker
  Worker --> Engine[Operation engine]
  API -->|step tests| Engine
  Engine --> Providers[HTTP services]
```

The API serves the production SPA and [OpenAPI 3.1 document](http://localhost:4000/api/openapi.json) after sign-in. The worker leases runs, schedules and polling tasks from SQLite. Runs pin the workflow version and resume at a checkpoint. An interrupted non-idempotent call is marked **unknown**. Check the provider before replaying, because replay starts again with the original event and today's workflow definition.

The default run retention is 30 days. Files expire in seven days. Connection credentials use AES-256-GCM at rest. Only reference credentials through connections. Literal values typed into workflow JSON, URLs or headers can become part of a stored definition.

## How to add an integration

1. Create `integrations/<id>/manifest.json`. The folder and manifest IDs must match. For a working example, copy [Notely](fixtures/new-integration/manifest.json) to `integrations/notely/manifest.json`.
2. Choose a category, icon, base URL and authentication method. Describe each credential in `auth.fields`, flag secret fields, and use `auth.apply` to attach credentials to requests. Supply a safe read operation in `auth.test`.
3. Define triggers or actions with stable keys, display names, inputs, samples and agent classifications. Hidden read operations can supply dynamic options. Use `output.path` to pick returned data and `expect` to check application-level errors.
4. Run `pnpm validate:integrations`. Fix any JSON-pointer errors, restart the API and worker, and inspect the generated catalog and connection form. No per-integration renderer is needed.
5. To exercise Notely, connect it to the local simulator, add **Save note** after a webhook and map `{{trigger.body.name}}` into the note. The [browser proof](e2e/demo.spec.ts) performs this sequence against a temporary integration directory.

Templates support data paths and named helpers. For example, `{{steps.s2.output.value}}` reads an earlier result. See the [manifest reference](docs/handover/03-integration-manifest.md) for helper syntax, visibility conditions, pagination, OAuth2, subscription lifecycles and polling cursors.

## Field types

| Type | Value and editor |
| --- | --- |
| `string` | Single line of text, optionally masked |
| `text` | Multiline text |
| `number` | Finite number with optional bounds |
| `boolean` | On/off switch |
| `select` | One static or remote option |
| `multiselect` | Several option values |
| `datetime` | Date and time |
| `cron` | Cron expression with a schedule preview |
| `json` | Structured JSON value or mapped data |
| `code` | Source text with a language hint |
| `keyValue` | Repeatable key and value pairs |
| `group` | Nested object with child fields |
| `list` | Repeatable objects |
| `condition` | Nested all/any predicates |
| `resource` | Resource selected by list, URL or ID |
| `file` | Workspace file reference |
| `dynamic` | Dependent fields supplied by a read operation |

## Use Trigloop with an AI agent

In **Settings → API tokens**, create a token with the scopes you need and copy it once into your local secret manager. Set `TRIGLOOP_TOKEN` in the environment of your client. The default scopes are `read`, `build` and `run`. You can revoke a token or filter **Settings → Audit log** by actor.

For a local checkout with the API running, test the CLI or start the stdio server.

```sh
pnpm --silent trigloop doctor --json
pnpm --silent trigloop workflows apply fixtures/demo.json --json
pnpm --silent trigloop workflows test <workflow-id> --json
pnpm --silent mcp --url http://localhost:4000
```

Use `trigloop login --url <origin> --token <token>` only on a trusted machine. It saves a local configuration file under your home directory. Environment variables avoid storing a token in shell history. Use `trigloop tool <name> '<json>' --json` for any MCP operation. These commands run the local workspace build.

### Claude Code

Register the HTTP server once from a shell that has the token set. This stores a resolved header in the client’s local configuration. See [Claude Code MCP settings](https://code.claude.com/docs/en/mcp).

```sh
claude mcp add --transport http trigloop http://localhost:4000/mcp --header "Authorization: Bearer $TRIGLOOP_TOKEN"
```

### Codex

Add this entry to `~/.codex/config.toml`. See the [Codex MCP configuration](https://developers.openai.com/codex/mcp/).

```toml
[mcp_servers.trigloop]
url = "http://localhost:4000/mcp"
bearer_token_env_var = "TRIGLOOP_TOKEN"
```

### Cursor

Merge this into your local `mcp.json` using the [MCP configuration reference](https://cursor.com/docs/context/mcp).

```json
{
  "mcpServers": {
    "trigloop": {
      "url": "http://localhost:4000/mcp",
      "headers": { "Authorization": "Bearer ${env:TRIGLOOP_TOKEN}" }
    }
  }
}
```

Ask the agent to list integrations, build a disabled workflow, and share approval links. Enter credentials only in the signed-in browser. Confirm destinations and side effects before approving. Activation requests expire in 24 hours and apply only to the version you reviewed. Destructive actions require approval. Agent-proposed installs also require approval by default. Only trusted administrators should change `TRIGLOOP_ALLOW_AGENT_INTEGRATIONS` because installed manifests affect the instance.

The HTTP server is stateless. The stdio entry point is `packages/mcp/dist/bin.js` after building. Regenerate the REST client after route changes with `pnpm generate:client`. See [agent tools](https://tanzir71.github.io/trigloop/agents/) and [the approval protocol](docs/handover/05-data-model-and-api.md).

## Development checks

```sh
pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm check:no-bespoke
pnpm validate:integrations
pnpm exec playwright install chromium
pnpm e2e
```

The browser suite runs a built app with an isolated database and mock service on ports 46101 and 46102. Run `pnpm site:dev` for the separate static site. See [CONTRIBUTING.md](CONTRIBUTING.md) for sign-off instructions and [DECISIONS.md](DECISIONS.md) for engineering choices.

### Website

Build the [static site](https://tanzir71.github.io/trigloop/) and serve the production files locally with the following commands.

```sh
pnpm site:build
pnpm site:preview
```

Run `pnpm site:check` and `pnpm site:audit` from a second terminal. The first checks internal links, sitemap coverage and Playwright interactions at four viewport widths. The second checks the homepage against the mobile Lighthouse budgets. Reports and screenshots go to `apps/site/test-results/`. Set `CHECK_SITE_URL` to check another deployment including its trailing slash.

Source lives on `main`. GitHub Pages serves only the contents of `apps/site/dist`, including `.nojekyll`, from the root of `gh-pages`. Deployment uses a direct branch push after local verification. The API, worker and user data remain on your own host.
