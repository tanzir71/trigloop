# PROGRESS

Current milestone: **M2**. Last green tag: **m1**

| Milestone | Status | Tag | Commit | Date |
|---|---|---|---|---|
| M0 Repository bootstrap | ✅ | m0 | [dc7bcc9](https://github.com/tanzir71/trigloop/commit/m0) | 2026-12-16 |
| M1 Schema core | ✅ | m1 | [m1](https://github.com/tanzir71/trigloop/commit/m1) | 2026-12-16 |
| M2 UI primitives | ⬜ | | | |
| M3 Schema renderer | ⬜ | | | |
| M4 Persistence and API | ⬜ | | | |
| M5 Execution engine and worker | ⬜ | | | |
| M6 Triggers | ⬜ | | | |
| M7 Generic web app | ⬜ | | | |
| M8 Accounts and OAuth2 | ⬜ | | | |
| M9 Hardening, E2E, extensibility proof | ⬜ | | | |
| M10 Agent interface (MCP, CLI, approvals) | ⬜ | | | |
| M11 Site, subpages and GitHub Pages | ⬜ | | | |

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

- Tag [m1](https://github.com/tanzir71/trigloop/commit/m1)
- Implemented Zod contracts, registry, semantic validation, JSON Schema export, MCP conversion and typed templates. Verified all eight unchanged seeds.
- Tests — 74 passing, including 33 invalid manifests. Full local gate passed.
- Decisions — See DECISIONS #3.
- Known gaps — None for this milestone.
