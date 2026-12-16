# AGENTS.md: Trigloop

Standing instructions for any coding agent working in this repository. Read this file before you make any change.

## What this is

Trigloop is an MIT-licensed, agent-native workflow-automation platform: trigger → steps → run log. The design spec lives in `docs/handover/`. `docs/handover/07-milestones.md` is the build plan. `PROGRESS.md` shows where the build stands.

## Non-negotiable rules

1. **Integrations are data.** Every integration is a JSON manifest under `integrations/<id>/manifest.json` that validates against `@trigloop/schema`. Built-in steps are manifests too: webhook, schedule, HTTP, filter, formatter and delay.
2. **No bespoke integration UI.** Code in `apps/web`, `packages/ui` and `packages/schema-form` must never name a specific integration id, operation key or field key. Every integration screen is rendered from its manifest. `pnpm check:no-bespoke` fails the build if this rule is broken.
3. **Primitives only.** Feature code in `apps/web` composes components from `@trigloop/ui`. It does not hand-roll styled `<button>`, `<input>`, `<select>` or `<dialog>` elements, and it does not import Radix directly. If a primitive is missing, add it to `packages/ui` along with a gallery entry.
4. **Extend the schema, not the UI.** If a manifest can't express a need, add a FieldSpec type, a property or an operation kind to `@trigloop/schema`. Then add a renderer for it in the field registry, add a test, and record the change in `DECISIONS.md`.
5. **Frozen contracts.** The types in `docs/handover/03-integration-manifest.md` and `docs/handover/04-ui-primitives-and-renderer.md` may be **extended** (new optional props, new field types). Existing fields must not be renamed or removed.
6. **Secrets.** Connection credentials are encrypted at rest (AES-256-GCM, key from `TRIGLOOP_ENCRYPTION_KEY`). They never reach the browser after they are saved, and they never appear in logs or run records. Redact them in every error message.
7. **Agent parity.** The REST API is the product; the web app, MCP server and CLI are clients of it. Any capability added to the UI is added to the API (with an `operationId`) and exposed as an MCP tool in the same milestone. Agents never receive secrets: credentials and enabling workflows go through human approval links.
8. **Reuse policy (keeps the repo MIT).** Copying code is allowed only from MIT/BSD/ISC/CC0 sources, with attribution in `THIRD_PARTY_NOTICES.md`. Apache-2.0 code (Node-RED, Trigger.dev, Kestra, RJSF) may be read for ideas, not pasted. **Never copy** from n8n (Sustainable Use License), Pipedream components, Automatisch (AGPL), Windmill (AGPL), the Inngest server (SSPL), Restate (BSL), Nango's `providers.yaml` (ELv2) or any `activepieces/**/ee/**` path. Integrations are rebuilt from public API docs.
9. **No expressions.** Templates are data paths plus named helpers. Never add an expression evaluator (see DECISIONS #1).
10. **Offline tests.** Tests never call real third-party APIs. Use `apps/mock-service` instead.

## Commands

```
pnpm install
pnpm dev               # web + api + worker + mock-service
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm check:no-bespoke
pnpm validate:integrations   # validates every manifest
pnpm e2e               # Playwright (from M9)
pnpm mcp               # MCP server over stdio against the dev API (from M10)
pnpm site:dev          # marketing site (from M11)
```

## Shipping

- Work goes straight to `main`. Don't use feature branches or pull requests.
- A milestone ships only when the full gate passes: `pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm check:no-bespoke`.
- Write commit messages as `M<N>: <summary>` (smaller `M<N>: ...` commits inside a milestone are fine). Tag the final commit `m<N>` and push with `git push origin main --follow-tags`.
- Update `PROGRESS.md` in the milestone's final commit.
- Log every judgment call the spec doesn't settle in `DECISIONS.md`, one dated entry each.

## Style

- TypeScript in strict mode everywhere. No `any` without a comment that explains why.
- Zod is the single source of truth for runtime shapes. Derive TS types with `z.infer`.
- Keep files small and named for what they do. Put tests next to the code as `*.test.ts(x)`.
