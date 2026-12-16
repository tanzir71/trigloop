# Prompt to paste into Codex

---

You are building **Trigloop** (the MIT-licensed, agent-native, open-source Zapier alternative you extend with one JSON file), an MVP workflow-automation platform in the style of Zapier. A trigger in one app starts a run, and a linear chain of action steps follows. The full brief is in the `handover/` folder next to you. Read every file in it before you write any code, in this order:

1. `handover/AGENTS.md`: standing rules. These bind you for the whole build.
2. `handover/docs/01-product-brief.md`
3. `handover/docs/02-architecture.md`
4. `handover/docs/03-integration-manifest.md`: frozen contract
5. `handover/docs/04-ui-primitives-and-renderer.md`: frozen contract
6. `handover/docs/05-data-model-and-api.md`
7. `handover/docs/06-execution-engine.md`
8. `handover/docs/07-milestones.md`: the plan you execute
9. `handover/docs/08-git-and-delivery.md`: how you ship
10. `handover/docs/09-brand-seo-and-landing-page.md`: product name, design tokens, SEO spec and landing page and subpages (Figma reference exports are in `handover/assets/`)
11. `handover/examples/integrations/*.json`: seed manifests

## The one architectural rule

The UI is **schema-driven**. Integrations are JSON manifests validated by `@trigloop/schema`. Every integration-facing screen is drawn by generic components: the catalog, integration detail, connection forms, trigger and action configuration, test output, and run step views. Those components are built from the shared primitives in `@trigloop/ui` and the renderer in `@trigloop/schema-form`. You must **never** write a page, component, route, or `if (integrationId === ...)` branch for a specific integration. If a manifest can't express something, extend the **schema** (and log it in `DECISIONS.md`). Don't special-case the UI. The `pnpm check:no-bespoke` gate enforces this rule.

## Agent-native rule

From M4 on, every capability goes through the REST API with an `operationId`, and from M10 it is also an MCP tool. Agents never see secrets; credentials and enabling workflows go through human approval links.

## Your job

1. **M0:** create a new GitHub repository named `trigloop` (**public**, so GitHub Pages can serve the site) with `gh`, following `docs/08-git-and-delivery.md`. Scaffold the monorepo, copy `handover/AGENTS.md` to the repo root and the rest of `handover/` to `docs/handover/`, and add `PROGRESS.md` and `DECISIONS.md` from `handover/templates/`. Push to `main`.
2. Then work through **M1 → M11** in order. For each milestone:
   - Build exactly the milestone's scope.
   - Make every acceptance criterion pass, and run the full gate: `pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm check:no-bespoke`.
   - Update `PROGRESS.md`.
   - Commit, tag `mN`, and **push directly to `main`**. Don't use pull requests or feature branches.
3. Don't stop between milestones to ask for approval. When the brief is silent, choose the simplest option that fits the contracts, record it in `DECISIONS.md`, and keep going.
4. Stop and report only if you hit a hard blocker: `gh` is not authenticated, the push is rejected, or a frozen contract is impossible to satisfy. Say exactly what is blocked and what you need.

When M11 is pushed, reply with a summary: the repo URL, the GitHub Pages URL, the tag for each milestone, what is working, known gaps, how to run the demo, and how to connect an AI agent over MCP.
