# PROGRESS

Current milestone: **M11 complete**. Last green tag: **m11**

| Milestone | Status | Tag | Commit | Date |
|---|---|---|---|---|
| M0 Repository bootstrap | ✅ | m0 | [dc7bcc9](https://github.com/tanzir71/trigloop/commit/m0) | 2026-12-16 |
| M1 Schema core | ✅ | m1 | [c3baa6d](https://github.com/tanzir71/trigloop/commit/m1) | 2026-12-16 |
| M2 UI primitives | ✅ | m2 | [6c80c3b](https://github.com/tanzir71/trigloop/commit/m2) | 2026-12-16 |
| M3 Schema renderer | ✅ | m3 | [495580f](https://github.com/tanzir71/trigloop/commit/m3) | 2026-12-16 |
| M4 Persistence and API | ✅ | m4 | [3b6b247](https://github.com/tanzir71/trigloop/commit/m4) | 2026-12-16 |
| M5 Execution engine and worker | ✅ | m5 | [008076a](https://github.com/tanzir71/trigloop/commit/m5) | 2026-12-16 |
| M6 Triggers | ✅ | m6 | [86a959f](https://github.com/tanzir71/trigloop/commit/m6) | 2026-12-16 |
| M7 Generic web app | ✅ | m7 | [1695cc7](https://github.com/tanzir71/trigloop/commit/m7) | 2026-12-16 |
| M8 Accounts and OAuth2 | ✅ | m8 | [57ae3b6](https://github.com/tanzir71/trigloop/commit/m8) | 2026-12-16 |
| M9 Hardening, E2E, extensibility proof | ✅ | m9 | [73a243f](https://github.com/tanzir71/trigloop/commit/m9) | 2026-12-16 |
| M10 Agent interface (MCP, CLI, approvals) | ✅ | m10 | [4a15056](https://github.com/tanzir71/trigloop/commit/m10) | 2026-12-16 |
| M11 Site, subpages and GitHub Pages | ✅ | m11 | [m11](https://github.com/tanzir71/trigloop/commit/m11) | 2026-12-16 |

Legend: ⬜ not started · ⏳ in progress · ✅ done · ⚠️ done with gaps

---

## Log

<!-- Append one block per milestone, newest at the bottom.

### M<N>: <title> (YYYY-MM-DD)
- Tag / SHA: m<N> / <sha>
- Shipped: …
- Tests: <n> passing (<unit> unit, <integration> integration)
- Deviations: … (see DECISIONS #k)
- Known gaps: …
-->

### M0 — repository bootstrap (2026-12-16)

- Tag [dc7bcc9](https://github.com/tanzir71/trigloop/commit/m0)
- Initialized 14 TypeScript workspaces, CI, the handover, all eight unchanged seeds, MIT licence and DCO.
- Tests — 1 workspace test passing. Full local gate passed.
- Decisions — See DECISIONS #1–2.
- Known gaps — Validation and UI policy checks are scheduled for M1 and M3.

### M1 — schema core and safe templates (2026-12-16)

- Tag [c3baa6d](https://github.com/tanzir71/trigloop/commit/m1)
- Implemented Zod contracts, registry, semantic validation, JSON Schema export, MCP conversion and typed templates. Verified all eight unchanged seeds.
- Tests — 74 passing, including 33 invalid manifests. Full local gate passed.
- Decisions — See DECISIONS #3.
- Known gaps — None for this milestone.

### Landing page first — M11 preview (2026-12-16)

- Direct branch publication requested by the owner. See DECISIONS #4.
- Astro homepage, responsive workflow preview, 25 static pages including the directory, docs, agent reference and comparisons. The agent reference currently derives from the API brief.
- Playwright checked 1440, 1024, 375 and 320 px, copy controls, menu, FAQ with and without JS, structured data, equal card heights and asset loading. Link checks cover the entire output and sitemap.
- Product work continues at M2. The landing page describes the target MVP. The Docker image and agent tools are not released yet. Final subpage and Lighthouse checks remain for M11.

### M2 — shared UI primitives and development gallery (2026-12-16)

- Tag [6c80c3b](https://github.com/tanzir71/trigloop/commit/m2)
- Added the light and dark design system, component inventory, app shell and developer gallery. The published homepage returned HTTP 200 and passed live desktop, tablet and mobile checks.
- Tests — 81 passing, including seven gallery, accessibility and keyboard tests. Native select keyboard navigation and both fonts verified in Chromium. Full local gate passed.
- Decisions — See DECISIONS #4–5.
- Known gaps — The app routes are scaffolds until M7.

### M3 — manifest-driven forms and UI policy checks (2026-12-16)

- Tag [495580f](https://github.com/tanzir71/trigloop/commit/m3)
- Implemented all 17 field types, live visibility, nested forms, conditional rules, tokens, inspection, paged options, dynamic fields, file upload and gallery fixtures. Production omits gallery code.
- Tests — 104 passing, with edit coverage for every field type and a negative policy fixture. Full local gate passed.
- Decisions — See DECISIONS #6.
- Known gaps — File and dynamic controls require the backend being built in M4–M5.

### M4 — persistence and API (2026-12-16)

- Tag [3b6b247](https://github.com/tanzir71/trigloop/commit/m4)
- Added SQLite migrations, encrypted connections, leased jobs, API scopes and audit records, OpenAPI, manifest-driven operations and an offline mock service.
- Tests — 112 passing tests, including concurrent leases and API integration checks. Full local gate passed.
- Decisions — See DECISIONS #7.
- Known gaps — Development auto-login remains until M8. Trigger activation follows in M6.

### M5 — execution engine and worker (2026-12-16)

- Tag [008076a](https://github.com/tanzir71/trigloop/commit/m5)
- Implemented declarative and built-in actions, paginated requests, file handling, safe crash recovery, deferred retries, run inspection, replay and redrive.
- Tests — 135 passing tests including simulated process failure, retry timing, echo redaction and file round-trips. Full local gate passed.
- Decisions — See DECISIONS #8.
- Known gaps — OAuth refresh follows in M8.

### M6 — webhooks, schedules and polling (2026-12-16)

- Tag [86a959f](https://github.com/tanzir71/trigloop/commit/m6)
- Added signed webhook ingress and subscription repair, schedule and polling jobs, long-poll trigger tests and disable-time cleanup.
- Tests — 143 passing tests including an API-to-worker webhook, five-minute fake-clock fires, CRM subscriptions, deduplication and cursor ordering. Full local gate passed.
- Decisions — See DECISIONS #9.
- Known gaps — No known milestone gaps.

### M7 — manifest-driven workflow editor and run history (2026-12-16)

- Tag [1695cc7](https://github.com/tanzir71/trigloop/commit/m7)
- Built the catalog, connection management, editor, testing drawer, autosave, settings and run inspection. Browser smoke in pnpm dev built the webhook → email filter → uppercase formatter → mock HTTP POST journey through the UI. Verified ADA LOVELACE in the response and a successful replay.
- Tests — 147 passing tests, including MSW route tests for search, credential entry, token insertion and failed attempts. Full local gate passed.
- Decisions — See DECISIONS #10.
- Known gaps — M8 replaces the development account and adds OAuth.

### M8 — account sessions and OAuth connections (2026-12-16)

- Tag [57ae3b6](https://github.com/tanzir71/trigloop/commit/m8)
- Added Argon2id accounts, authenticated routes, a local demo seed and generic OAuth2 with PKCE, refresh and reconnect. Verified the seeded login, protected Settings redirect and logout in Chromium.
- Tests — 150 passing tests including production cookie flags, cross-workspace isolation and an offline OAuth flow. Full local gate passed.
- Decisions — See DECISIONS #11.
- Known gaps — The OAuth provider is a test-only fixture.

### M9 — production server, end-to-end tests and integration proof (2026-12-16)

- Tag [73a243f](https://github.com/tanzir71/trigloop/commit/m9)
- Shipped the SPA server, process runner, Compose definition, multi-stage Dockerfile, field reference and Notely manifest proof. Both headless production tests passed, including replay and installing a manifest without application changes.
- Tests — 150 passing unit and integration tests in under two minutes, 2 passing Playwright tests and a valid docker compose config. Full local gate passed.
- Decisions — See DECISIONS #12.
- Known gaps — Docker Desktop Linux engine pipe unavailable, so neither docker build --check nor Compose boot could run.

### M10 — typed API client, MCP tools, CLI and human approvals (2026-12-16)

- Tag [4a15056](https://github.com/tanzir71/trigloop/commit/m10)
- Added scoped token and audit screens, version-bound approvals, approved integration installs, action tools, MCP resources and prompts, HTTP and stdio transports, and the generated client. Development approval links open the Vite app.
- Tests — 154 passing tests including API parity, scope enforcement and redaction, plus all four production Playwright tests including the SDK and CLI. Full local gate passed.
- Decisions — See DECISIONS #13.
- Known gaps — The MCP server and CLI run from the checkout. No packages were published to npm.

### M11 — publish the verified site and stabilize Windows demo startup (2026-12-16)

- Tag [m11](https://github.com/tanzir71/trigloop/commit/m11)
- Shipped the landing page first, then completed 33 static pages, including 7 comparisons, 8 integration detail pages, 11 Markdown guides and the generated 31-tool MCP table. Pushed [988c89c](https://github.com/tanzir71/trigloop/commit/988c89c) directly to gh-pages from [9fc36ec](https://github.com/tanzir71/trigloop/commit/9fc36ec). All 33 public pages returned 200. Restarted the local demo and verified login, approval redirect and CLI workflow tests.
- Tests — 154 unit and integration tests, 4 production E2E tests, 8 validated manifests, sitemap and link checks, live Playwright checks at 1440, 1024, 375 and 320 pixels. Local mobile Lighthouse scored 100 in all four categories with 1.51 s LCP, 0 CLS and 548 bytes of inline JavaScript. Full local gate passed.
- Decisions — See DECISIONS #4, #14 and #15. Direct branch publishing replaces repository workflows at the owner’s request. GitHub provides its own managed Pages deployment.
- Known gaps — The live site is static. The app and MCP server are self-hosted. Docker Desktop was unavailable for the container boot check recorded under M9.
