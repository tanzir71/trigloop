# Trigloop: Codex handover

This folder is a complete build brief for **Codex** to build **Trigloop**, an MVP workflow-automation platform (an MIT-licensed, self-hosted, agent-native Zapier alternative), plus its SEO site on GitHub Pages. It is meant to be handed over as is.

The core idea is that **integrations are data, not pages**. Each integration is a JSON manifest. One set of shared UI primitives and one schema-driven renderer draw every catalog card, connection form, step-config panel and output view. Adding an integration means adding a manifest. It never means adding a React page.

## What's in here

| File | Purpose |
|---|---|
| [CODEX_PROMPT.md](CODEX_PROMPT.md) | **The prompt to paste into Codex.** Start here. |
| [AGENTS.md](AGENTS.md) | Standing rules for Codex. Copied to the new repo root in M0, where Codex reads it automatically. |
| [docs/01-product-brief.md](docs/01-product-brief.md) | What the MVP does, for whom, and what is out of scope |
| [docs/02-architecture.md](docs/02-architecture.md) | Stack, monorepo layout, runtime processes, and the reasons behind them |
| [docs/03-integration-manifest.md](docs/03-integration-manifest.md) | **Frozen contract:** the manifest, FieldSpec and HTTP-operation schema |
| [docs/04-ui-primitives-and-renderer.md](docs/04-ui-primitives-and-renderer.md) | **Frozen contract:** the primitive set, the field registry and how SchemaForm renders |
| [docs/05-data-model-and-api.md](docs/05-data-model-and-api.md) | Database tables and HTTP API surface |
| [docs/06-execution-engine.md](docs/06-execution-engine.md) | Triggers, the job queue, runs, templating, retries and secrets |
| [docs/07-milestones.md](docs/07-milestones.md) | **The build plan:** M0 to M11, each with scope, acceptance criteria and a push to `main` |
| [docs/08-git-and-delivery.md](docs/08-git-and-delivery.md) | Repo creation, commit, tag and push protocol |
| [docs/09-brand-seo-and-landing-page.md](docs/09-brand-seo-and-landing-page.md) | **Name, SEO and landing page:** why Trigloop, the keyword plan, meta and JSON-LD, design tokens and typography, Figma component map, final page copy, and responsive rules |
| [assets/](assets/) | Figma exports: landing page and the `/compare/n8n-alternative`, `/docs/manifest-spec`, `/integrations` and `/agents` subpages |
| [templates/PROGRESS.md](templates/PROGRESS.md) | Ledger that Codex keeps up to date in the repo |
| [templates/DECISIONS.md](templates/DECISIONS.md) | Log for choices Codex makes where the brief is silent |
| [examples/integrations/](examples/integrations/) | Seed manifests that must validate and render unchanged |

## How to use it

1. Open Codex (CLI, IDE or cloud) in an **empty working folder** where `git` and an authenticated `gh` are available. Check with `gh auth status`.
2. Copy this whole folder into that working folder as `handover/`, or give Codex its path.
3. Paste the contents of `CODEX_PROMPT.md` into Codex.
4. Codex creates the **public** GitHub repo (needed for GitHub Pages), then builds milestone by milestone. It pushes each completed milestone straight to `main` with a tag (`m0`, `m1`, …).
5. Follow progress in the repo's `PROGRESS.md`, or with `git log --oneline` and the tags.

To change the product name, the repo name or visibility, or a stack choice, edit `CODEX_PROMPT.md` and `docs/02-architecture.md` before you hand it over.
