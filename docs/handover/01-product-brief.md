# 01: Product brief

## One line

A self-hostable workflow-automation tool. When something happens in app A, it runs steps in apps B, C and D. Every integration is defined by a declarative manifest and rendered by one generic UI. Everything a person can do in the UI, an AI agent can do through the built-in MCP server, CLI and REST API, with a human approving credentials.

## Who it's for (MVP)

A technical solo operator or a small team. They want Zapier-style automations they can self-host, they want to add new integrations by writing JSON, not frontend code, and they increasingly want their AI coding agent (Claude Code, Codex, Cursor) to set things up for them.

## Core concepts

| Concept | Meaning |
|---|---|
| **Integration** | An app Trigloop can talk to (GitHub, Slack, HTTP, …), defined by one manifest |
| **Connection** | A saved, encrypted credential set for an integration, whose shape comes from the manifest's `auth` block |
| **Trigger** | The first step of a workflow: webhook, schedule, or polling |
| **Action** | Any later step that does work (HTTP call, filter, formatter, delay, an integration operation) |
| **Workflow** | One trigger plus an ordered list of action steps, with on/off state |
| **Run** | One execution of a workflow for one trigger event, with per-step input, output, status, timing and error |
| **Mapping** | Step inputs can reference earlier output with template tokens, e.g. `{{trigger.body.email}}` or `{{steps.s2.output.id}}` |

## MVP user journeys (the acceptance demo)

1. **Browse** the integration catalog: a searchable grid rendered from manifests.
2. **Connect** an account. The connection dialog is generated from `auth.fields` (or a generic OAuth2 button), with a "Test connection" check.
3. **Build** a workflow:
   - pick a trigger, configure it (the form is generated) and copy the webhook URL if there is one;
   - send or fetch a test event and inspect the sample output in a tree viewer;
   - add actions, and configure them with forms whose fields accept mapped tokens from earlier steps through a token picker;
   - "Test step" runs a single step with sample data and shows its output;
   - turn the workflow **on**.
4. **Observe**: a runs list per workflow, and a run detail with each step's resolved input, output, error and duration. Failed runs can be **replayed**.

**Agent journey (automated in M10):** an MCP client connected with a scoped token lists integrations, creates the same demo workflow, tests each step, requests a connection (the human opens the approval link and enters the key), and asks to enable the workflow (the human approves). The run is visible in the UI and the audit log shows every agent action.

The scripted demo, automated in M9, works like this. A webhook receives `{name, email}`. A Filter step continues only when the email ends with `@example.com`. A Formatter step uppercases the name. An HTTP POST sends the result to the mock service. The run is visible end to end in the UI.

## In scope

- Manifest-defined integrations, with **declarative HTTP** operations (no per-integration code) plus a small set of built-in operations implemented in the engine.
- Trigger kinds: `webhook`, `schedule` (cron), `polling` (declarative HTTP list plus dedupe).
- Linear workflows with **Filter** as a stop condition.
- Auth kinds: `none`, `apiKey`, `basic`, `bearer`, `oauth2` (authorization code, generic and driven by the manifest).
- Run history, step logs, retries with backoff, manual replay.
- Email and password user accounts, with one workspace per user. The tables carry `workspace_id` so teams can come later.

- A static, SEO-optimised marketing site (`apps/site`) built from the Figma landing page design with the same UI primitives (see doc 09).
- **Agent interface from day one** (doc 05 § Agent interface): scoped API tokens, a generated OpenAPI spec, an MCP server (`@trigloop/mcp`), a CLI (`trigloop`), human approval links for credentials and enabling workflows, an audit log, and `llms.txt` on the site.
- Licensed **MIT**, with no enterprise edition or feature gates.

## Out of scope (do not build)

- Branching (paths), loops or iterators, sub-workflows
- Custom code steps (JS or Python sandboxes)
- A marketplace, billing, usage plans or team roles
- A drag-and-drop canvas. The MVP editor is a vertical step list.
- Real third-party integrations beyond the seed manifests. Integrations that need real accounts are not exercised in tests.
- Multi-region deployment, or horizontal worker scaling beyond "you can run N workers safely"

## Quality bar

- Adding a new declarative integration means dropping in one manifest folder, with **zero** web-app changes. M9 proves this with a test.
- All tests run offline in under 2 minutes on a laptop.
- No credential ever appears in an API response, a log line or a run record.
