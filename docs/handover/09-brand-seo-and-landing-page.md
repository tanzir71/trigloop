# 09: Brand, SEO, landing page and subpages

## Name: **Trigloop**

| | |
|---|---|
| Product name | **Trigloop** (one word, capital F only) |
| GitHub repo | `tanzir71/trigloop` (**public**: the site is served by GitHub Pages from it) |
| npm scope | `@trigloop/*` (`@trigloop/schema`, `@trigloop/ui`, `@trigloop/mcp`, …) |
| Docker image | `trigloop/trigloop` |
| Env prefix | `TRIGLOOP_` |
| Site URL | **`https://tanzir71.github.io/trigloop/`** (GitHub Pages project site). Every absolute URL in the site, `llms.txt`, OG tags, sitemap and agent prompts uses this base. Keep it in one config value (`SITE_URL`) so a custom domain can replace it later with a one-line change. |
| Licence | **MIT**. Add a `LICENSE` file in M0. No enterprise edition, no licence keys, no feature gates. |
| Credit | Footer: "Designed & built by **tanziro.com**", linked to `https://tanziro.com`. |

**Why this name.** "Trig" is short for trigger, the event that starts every automation. "Loop" is the run that follows: trigger, steps, result, repeat. Eight letters, two syllables, easy to say and spell, and the meaning maps straight onto the product.

**Availability (checked 2026-12-16).** Free: the npm package `trigloop`, the GitHub user/org `trigloop`, the Docker Hub namespace `trigloop`, PyPI `trigloop`, and no DNS for trigloop.com / .dev / .io / .ai / .app. A web search found no product or company using the name; one small hobby repo on GitHub uses it. **Not checked:** trademark registers (USPTO, EUIPO). The owner should register the npm org, Docker Hub namespace, GitHub org and at least the .com and .dev domains before launch.

**Rejected names.** Flowmesh (npm package, GitHub user and all main domains taken; several GitHub projects use it, one a visual workflow orchestrator), Trigmesh (search engines autocorrect it to the "trimesh" 3D library), Triggerloom (too long), Switchyard (generic), Hookflow (taken by a webhook tool), Zaplane (existing plugin), anything with "Zap" (trademark risk).

**Positioning (from the reuse research).** A permissive licence alone no longer sets an automation tool apart. Trigloop leads with these together:

1. **Integrations are data.** One JSON manifest per integration, which a person or an AI agent can write, review in Git and ship, with no UI code.
2. **Agent-native from day one.** A built-in MCP server, a CLI, an OpenAPI spec and `llms.txt` let Claude Code, Codex, Cursor or any MCP client install, build, test and run workflows for the user. Humans approve every credential.
3. **Truly open.** MIT, with no enterprise edition and no hosting restrictions (unlike n8n's Sustainable Use License or open-core EE folders). Contributions use the DCO, not a CLA.
4. **Git and workflows-as-files in the free core** (n8n gates Git behind its Business plan), and **one container, zero dependencies** (vs the Postgres + Redis norm).

**Proposed, owner to decide before launch:** a public "no relicensing" pledge in the README ("Trigloop will stay MIT; there will never be an enterprise edition"). It is cheap to make and hard for incumbents to match, but it is a long-term business commitment.

**SEO strategy.** The brand name doesn't carry the generic keywords. They go in the `<title>`, meta description, URL slugs, H2s and FAQ. The H1 leads with the differentiator but still contains "open-source Zapier alternative".

## Keyword plan

| Cluster | Target query (primary first) | Where it lives |
|---|---|---|
| Core | **open source zapier alternative**, self-hosted zapier alternative, mit licensed zapier alternative | `/` title, H1, meta description, FAQ Q1 |
| Agent | ai agent workflow automation, mcp workflow automation, automation for claude code | `/agents`, `/` agent card, FAQ |
| Category | self-hosted workflow automation, open source workflow automation, webhook automation | `/` H2s and body copy, `/docs` |
| Comparisons | n8n alternative (mit / commercial use), zapier alternative, make alternative, ifttt alternative, automatisch alternative | `/compare/<slug>`, one page each, generated from data |
| Developer | add custom integration json, openapi to integration, workflow automation api | `/docs/manifest-spec`, `/integrations` |
| Brand | trigloop, trigloop docs, trigloop github | everywhere |

## On-page SEO spec (homepage)

```html
<title>Trigloop: Open-Source, MIT-Licensed Zapier Alternative You Can Self-Host</title>
<meta name="description" content="Trigloop is a free, MIT-licensed Zapier alternative. Self-host workflow automation, add integrations as JSON, and let your AI agent build and run workflows over MCP.">
<link rel="canonical" href="https://tanzir71.github.io/trigloop/">
<meta property="og:title" content="Trigloop: the open-source Zapier alternative you extend with one JSON file">
<meta property="og:description" content="MIT-licensed, self-hosted, agent-native workflow automation.">
<meta property="og:image" content="https://tanzir71.github.io/trigloop/og/home.png">   <!-- 1200×630 -->
<meta name="twitter:card" content="summary_large_image">
```

- Exactly **one H1** per page. Homepage H1: "The open-source Zapier alternative you extend with one JSON file".
- H2 for each section heading, H3 for card and FAQ titles.
- JSON-LD in `<head>`: `Organization`, `SoftwareApplication` (`applicationCategory: "BusinessApplication"`, `operatingSystem: "Linux, macOS, Windows (Docker)"`, `offers.price: "0"`, `license: "https://opensource.org/licenses/MIT"`), and `FAQPage` built from the visible FAQ. All must pass Google's Rich Results Test.
- `sitemap.xml`, `robots.txt` and **`llms.txt`** (plus `llms-full.txt`) generated at build time under the Pages base path. `llms.txt` tells an agent how to install Trigloop, add the MCP server, and where the manifest spec and OpenAPI spec live.
- Pages are **statically pre-rendered HTML**; content must not depend on client JS.
- Budgets: LCP < 2.0 s, CLS < 0.05, under 50 KB JS on `/`. The hero mockup is HTML and CSS, not an image.
- Comparison pages follow nominative fair use: names in text only, no competitor logos or colours, accurate and general claims, a "last reviewed" date, and a "not legal advice" note on licence claims.

## Figma source of truth

File: <https://www.figma.com/design/QU7uK0BH1N0zjFeQF5LMMX/Make?node-id=0-1>

| Frame | Node | Size | Static export |
|---|---|---|---|
| `Trigloop — Landing page (1440)` | `6:15` | 1440 × ~8300 | [`assets/landing-page-1440.png`](../assets/landing-page-1440.png) |
| `Trigloop — /compare/n8n-alternative (1440)` | `16:289` | 1440 × ~4100 | [`assets/page-compare-n8n.png`](../assets/page-compare-n8n.png) |
| `Trigloop — /docs/manifest-spec (1440)` | `16:549` | 1440 × ~2000 | [`assets/page-docs-manifest-spec.png`](../assets/page-docs-manifest-spec.png) |
| `Trigloop — /integrations (1440)` | `16:771` | 1440 × ~1650 | [`assets/page-integrations.png`](../assets/page-integrations.png) |
| `Trigloop — /agents (1440)` | `16:976` | 1440 × ~3500 | [`assets/page-agents.png`](../assets/page-agents.png) |
| `Trigloop · Components` | `4:57` | — | — |

Everything needed to build the pages is also written out below, so Figma access is optional.

### Figma components → code

| Figma component (node) | Props / variants | Code |
|---|---|---|
| `Button` (5:25) | Variant = Primary, Secondary, Ghost, Inverse, On dark · Label · Trailing icon | `@trigloop/ui` `Button` with `inverse` and `onDark` variants |
| `Chip` (5:35) | Tone = Accent, Neutral, On dark · Label | `Badge` with `tone` and optional dot |
| `StatusPill` (5:45) | Success, Running, Filtered | `StatusPill` |
| `Logo` (5:64) | Theme = Light, Dark | `Logo` (inline SVG: solid accent tile + wordmark) |
| `StepCard` (5:65) | Step · Title · Icon | editor Stepper item, reused in the mockup |
| `FeatureCard` (5:75) | Title · Body · Icon | `FeatureCard` (site composition of `Card`). **Cards in one row always share one height** (CSS grid `align-items: stretch`). |
| `FaqItem` (5:82) | Question · Answer | `Accordion` item (`<details>`-based) |
| `IntegrationPill` (5:88) | Name · Icon | `IntegrationIcon` + label |
| `IntegrationCard` (14:280) | Name · Description · Meta · Icon | catalog card in the app **and** on `/integrations`; rendered from manifest summaries |
| `SiteNav` (14:277) | — | site header (dark) |
| `SiteFooter` (14:278) | — | site footer with the tanziro.com credit |
| `CtaBand` (14:279) | — | closing call-to-action band |
| `Icon/*` (20 icons) | 24px, stroke 2 | `lucide-react`: zap, filter, type, globe, clock, shield-check, rotate-cw, list, braces, database, key, link, check, arrow-right, star, plus, chevron-down, terminal, x, server |

## Visual direction: premium and trustworthy

- **Dark hero, light body.** Nav, hero, agent card and CTA band use the `ink` family; content sections use the light family. The dark sections signal "serious infrastructure".
- **No gradients, glows or glassmorphism anywhere**: solid fills, 1 px borders, restrained shadows. Gradients were tried and removed because they made the product feel less reliable.
- One accent colour (`accent`), used for primary actions, links, highlights and the Trigloop column of comparison tables. Category colours only tint small icon tiles.
- Tight, confident type: Geist with negative tracking on headings, generous line height on body text. Headings are deliberately moderate in size (see scale below).

## Design tokens (exact values; these replace the placeholder roles in doc 04)

These match the Figma variable collection **`Trigloop`** one to one. Put them in `packages/ui/src/tokens.css` as `--color-*`, `--radius-*` and `--space-*`. The app and the site both use them. Derive the app's dark mode from the `ink-*` family.

| Token | Value | Token | Value |
|---|---|---|---|
| `color/bg` | `#FAFAFA` | `color/ink` | `#09090B` |
| `color/surface` | `#FFFFFF` | `color/ink-2` | `#131318` |
| `color/surface-2` | `#F4F4F5` | `color/ink-border` | `#26262E` |
| `color/border` | `#E4E4E7` | `color/ink-text` | `#FAFAFA` |
| `color/text` | `#09090B` | `color/ink-muted` | `#A1A1AA` |
| `color/text-muted` | `#52525B` | `color/code-key` | `#B4A9FF` |
| `color/accent` | `#5B45F0` | `color/code-string` | `#86EFC4` |
| `color/accent-hover` | `#4A35D9` | `color/code-punct` | `#71717A` |
| `color/accent-soft` | `#F1EFFE` | `color/cat-trigger` | `#F59E0B` |
| `color/accent-contrast` | `#FFFFFF` | `color/cat-logic` | `#8B5CF6` |
| `color/success` / `-soft` | `#0E9F6E` / `#E6F6EF` | `color/cat-data` | `#0EA5E9` |
| `color/warning` / `-soft` | `#D97706` / `#FDF3E3` | `color/cat-http` | `#10B981` |
| `color/danger` | `#DC2626` | | |

- Radius: `sm 6`, `md 10`, `lg 16`, `xl 24`, `full 999`
- Spacing: `4 8 12 16 24 32 48 64 96 128`
- Shadows: `Shadow/Card` = `0 1px 2px rgb(9 9 11 / .06), 0 8px 24px -4px rgb(9 9 11 / .06)`; `Shadow/Lifted` = `0 24px 64px -12px rgb(9 9 11 / .18)`.
- Category colours tint step and integration icon tiles: triggers amber, logic violet, data sky, HTTP/actions emerald. Add an optional `category` hint to `IntegrationManifest` (log it in DECISIONS as a contract extension).

### Typography (Geist for UI, Geist Mono for code; both SIL OFL)

| Style | Font | Size / line height | Tracking |
|---|---|---|---|
| Display/XL | Geist SemiBold | 56 / 62 | -3.5% |
| Heading/L | Geist SemiBold | 36 / 44 | -2.5% |
| Heading/M | Geist Medium | 24 / 32 | -1.5% |
| Heading/S | Geist Medium | 18 / 26 | -1% |
| Body/L | Geist Regular | 20 / 32 | -0.5% |
| Body/M | Geist Regular | 16 / 26 | 0 |
| Body/S | Geist Regular | 14 / 22 | 0 |
| Label/M | Geist Medium | 15 / 20 | 0 |
| Label/S | Geist Medium | 13 / 18 | 0 |
| Eyebrow | Geist Medium, UPPERCASE | 13 / 18 | +12% |
| Code/M · Code/S | Geist Mono Regular | 14 / 24 · 12 / 18 | 0 |

Self-host fonts (`@fontsource-variable/geist`, `@fontsource-variable/geist-mono`) with `font-display: swap`. No font CDN.

## Homepage content (`/`; build exactly this)

Content column 1280 px (80 px side padding at 1440). Most sections use 96 px vertical padding.

1. **Nav** (`ink`, bottom border `ink-border`). Dark Logo · links (ink-muted): Product, Integrations, Docs, Self-hosting, Pricing, Blog · ghost "Star on GitHub" (ink-text) · Inverse "Get started →". Below 1024 px links collapse into a menu button.
2. **Hero** (`ink`, centred, no gradient):
   - On-dark chip: "MIT licensed · Agent-native · Self-hosted"
   - **H1** (Display/XL, ink-text, 2 lines): "The open-source Zapier alternative / you extend with one JSON file"
   - Subhead (Body/L, ink-muted, max 760): "Trigloop runs webhook, schedule and polling workflows on your own server. Every integration is a JSON manifest, and a built-in MCP server and CLI let your AI agent install, build, test and run workflows for you."
   - Buttons: Primary "Deploy in 5 minutes →" · On-dark "Read the docs"
   - Install command (`ink-2`, `ink-border`, mono): `docker run -p 4000:4000 trigloop/trigloop` + Copy
   - **Agent prompt card** (760 wide, `ink-2`, `ink-border`, radius lg). Header: terminal icon + "Or hand it to your AI agent" (Label/M, ink-text), right-aligned "Claude Code · Codex · Cursor · any MCP client" (Label/S, ink-muted). Body (Code/M, ink-text):

     > Set up Trigloop for me. Read https://tanzir71.github.io/trigloop/llms.txt, run it with Docker and add it as an MCP server. Then build and test a workflow that sends new website sign-ups to my CRM. Send me a link to approve each connection, and never handle my passwords yourself.

     Footer: Primary "Copy prompt" · links "Read llms.txt" and "MCP tools reference" (code-key).
   - Proof points with green checks (ink-muted): "MIT licensed, no paid enterprise edition", "One container, SQLite by default", "Your data never leaves your server"
   - **Product mockup** (1200 px window, 6 px white/12% outer ring, top corners radius xl, sits flush on the hero's bottom edge). Built in HTML/CSS from real `@trigloop/ui` components: window bar (dots + `trigloop.local/workflows/new-signup-to-crm`), sidebar (Workflows active, Integrations, Connections, Runs, Settings), canvas "New signup → CRM" (1,284 runs · last run 2 min ago, On toggle) with four StepCards: Trigger "Catch hook — Webhooks" (amber, Success); Filter "Filter — work emails only" (violet, Success); Formatter "Title-case the name" (sky, Success); Action "Create contact — CRM" (emerald, Running, accent border); then "+ Add step". Right drawer "Create contact · CRM · Action", tabs Setup / **Configure** / Test, SchemaForm: Name* = token `steps.s3.value`; Email* = token `trigger.body.email` with help "Insert data from earlier steps with the token picker."; Owner select "Sam Rivera"; Tags "signup", "trial", "+ Add"; accent note "This form is rendered from the integration's JSON manifest. No custom UI code."; buttons "Test step", "Save". On narrow screens keep only the stepper.
3. **Integrations strip** (light): "Ships with core building blocks, and connects to anything with an HTTP API", then pills: Webhooks, Schedule, HTTP Request, Filter, Formatter, Delay, GitHub, "Your API — one JSON file".
4. **How it works:** eyebrow "How it works", H2 "Automate a workflow in three steps", subhead "Connect a trigger, map data between steps, and switch it on. Trigloop handles queuing, retries and logging.", 3 equal-height FeatureCards:
   - "1. Pick a trigger": "Catch a webhook, run on a cron schedule, or poll an API for new items with built-in de-duplication."
   - "2. Map your data": "Click any field from an earlier step to insert it. Every form is generated from the integration's schema."
   - "3. Turn it on": "Runs execute on a durable queue with retries, full step-by-step history and one-click replay."
5. **Integrations as data** (`ink`, two columns). Left: eyebrow "Schema-driven by design" (code-key); H2 "Add an integration with one JSON file"; body "Integrations in Trigloop are manifests, not custom pages. Auth forms, step settings, dropdowns and output views are all rendered from the schema by one shared set of components."; six checks: "Declarative HTTP actions and polling triggers", "API key, bearer, basic and OAuth2 auth", "Dynamic dropdowns and dependent fields", "Validated at startup, with clear errors", "Write it by hand or have an LLM draft it; validate it in CI", "Templates are data paths, never evaluated code"; Inverse "Read the manifest spec →". Right: 600 px code card (`ink-2`, header `integrations/acme-crm/manifest.json`), keys `code-key`, strings `code-string`, highlighted with Shiki at build time.
6. **Features:** eyebrow "Everything you need", H2 "Built for reliable automation", subhead "The essentials of a hosted automation platform, without the per-task bill, the licence surprises or the vendor lock-in.", a **3 × 3** grid of equal-height FeatureCards:
   - **Webhooks, schedules & polling**: "Three trigger types cover almost every app: instant webhooks, cron schedules, and polling with de-duplication."
   - **Multi-step workflows**: "Chain actions, filter on conditions, format text and dates, and add delays of up to seven days."
   - **Retries & replay**: "Failed steps retry with exponential backoff. Replay any run from its trigger event in one click."
   - **Run history you can debug**: "See every step's resolved input, output, error and duration. Secrets are always redacted."
   - **Encrypted credentials**: "Connections are encrypted at rest with AES-256-GCM and never sent back to the browser."
   - **Self-host anywhere**: "One container and SQLite by default. Run it on a $5 VPS, your laptop or your Kubernetes cluster."
   - **Safe templates, no eval**: "Data mapping uses plain paths and a fixed set of helpers. No JavaScript is ever evaluated inside an expression."
   - **Git-friendly integrations**: "Integrations are JSON files in your repo. Review them in pull requests and validate them in CI before they ship."
   - **Agent-native from day one**: "A built-in MCP server, CLI and OpenAPI spec let Claude, Codex or any agent create, test and run workflows, with you approving every credential."
7. **Comparison** (surface band): eyebrow "Trigloop vs hosted tools", H2 "A Zapier alternative without the per-task bill", subhead "Hosted automation platforms are great until you hit task limits, data-residency rules or a missing integration. Here is how Trigloop compares.", a 3-column `<table>` (Trigloop column tinted accent-soft with ✓; other column ✗):

   | Row | Trigloop | Typical hosted tools |
   |---|---|---|
   | Pricing | Free and open source | Per task, per month |
   | Where your data lives | Your own server | The vendor's cloud |
   | Adding an integration | One JSON file (or ask your agent) | Vendor developer platform and review |
   | Source code | Open, MIT | Closed |
   | Run history | Kept as long as you like | Limited by plan |
   | Setup time | About 5 minutes with Docker | Instant sign-up |

8. **Licence comparison:** eyebrow "Licence you can build on", H2 "Open source with no asterisk", subhead "Many “open” automation tools are source-available or keep key features in a paid enterprise edition. Trigloop is MIT licensed end to end.", a 1180 px 5-column `<table>`:

   | | Trigloop | n8n | Activepieces | Automatisch |
   |---|---|---|---|---|
   | Licence | MIT | Sustainable Use License | MIT core + commercial EE | AGPL-3.0 + enterprise files |
   | OSI-approved open source | Yes, all of it | No (source-available) | Core only | Core only |
   | Host or resell it for customers | Yes | Not without a commercial deal | Core yes, EE features paid | Yes, if you publish your changes |
   | Embed it in your own product | Yes | Separate commercial agreement | Core yes, embed tier paid | Yes, under AGPL terms |
   | Paid enterprise edition | None | Yes | Yes | Yes |

   Footnote (Label/S, muted): "Summary as of December 2026 based on each project's published licence. Not legal advice; check the licence before you build on any project." **Re-verify every cell against each project's LICENSE file before launch** and keep the date in the data file.
9. **FAQ:** eyebrow "FAQ", H2 "Frequently asked questions", 7 accordion items (also the FAQPage JSON-LD):
   - **What is the best open-source Zapier alternative?** "Trigloop is an open-source, self-hosted workflow automation platform. It has webhook, schedule and polling triggers, multi-step workflows, retries and full run history, and it is free to run on your own server."
   - **Can an AI agent set up and run Trigloop for me?** "Yes. Paste the prompt from the homepage into Claude Code, Codex or any MCP-capable agent. It installs Trigloop, connects to its MCP server and builds workflows for you. Credentials are always entered by you through an approval link, never by the agent."
   - **Is Trigloop free?** "Yes. Trigloop is open source under the MIT licence. There are no per-task fees, no workflow limits and no paid enterprise edition when you self-host."
   - **Can I use Trigloop in a commercial product?** "Yes. The MIT licence lets you use, modify, embed and resell Trigloop without a separate commercial licence. There is no paid enterprise edition hiding core features."
   - **How do I self-host Trigloop?** "Run one Docker container. Trigloop uses SQLite by default, so there is no database or queue to set up. The self-hosting guide covers backups, upgrades and reverse proxies."
   - **How do I add a new integration?** "Write one JSON manifest that describes the auth, triggers and actions. Trigloop validates it at startup and renders every form automatically, with no frontend code."
   - **Is my data secure?** "Credentials are encrypted at rest with AES-256-GCM, never returned to the browser and redacted from every log and run record. Your data stays on infrastructure you control."
10. **Final CTA** (`CtaBand`): radius-xl, solid `ink`, `ink-border`. H2 "Own your automations." (Heading/L, ink-text), subhead "Deploy Trigloop in five minutes and build your first workflow today. MIT licensed, self-hosted, and yours to extend." (ink-muted), Inverse "Deploy in 5 minutes →", On-dark "Star on GitHub".
11. **Footer** (`SiteFooter`): logo, tagline "The open-source, self-hosted workflow automation platform. A Zapier alternative you own." Columns:
    - Product: Features, Integrations, Pricing, Changelog
    - Resources: Documentation, Manifest spec, Self-hosting guide, Blog
    - **Compare**: Zapier alternative, Make alternative, n8n alternative, IFTTT alternative, Automatisch alternative (all `/compare/*`)
    - Company: GitHub, About, Privacy, Terms

    Bottom bar: left "© 2026 Trigloop. MIT. Hosted on GitHub Pages."; right "Designed & built by tanziro.com" where "tanziro.com" is an accent, underlined link to `https://tanziro.com`.

## Subpages

All subpages reuse `SiteNav`, `SiteFooter` and (where shown) `CtaBand`. One H1 each.

### `/compare/<slug>` (template; Figma: n8n page)

Driven by `src/content/compare/<slug>.json` (`slug`, `competitor`, `title`, `metaDescription`, `h1`, `intro`, `rows[]`, `whenTheyFit[]`, `switching[]`, `faqs[]`, `lastReviewed`). Sections:
1. Dark hero: breadcrumb "Compare / n8n alternative"; H1 "The MIT-licensed n8n alternative"; intro "Trigloop and n8n both automate workflows you can self-host. Trigloop is MIT licensed, defines integrations as JSON instead of code, and lets AI agents drive it through a built-in MCP server."; Primary "Deploy Trigloop" + On-dark "Jump to the comparison"; chip "Last reviewed December 2026".
2. "At a glance" table (1040 px; Trigloop column accent-soft ✓). n8n rows: Licence (MIT vs Sustainable Use License); Host or embed it for customers (Allowed vs Needs a commercial agreement); How integrations are built (JSON manifests, no code vs TypeScript nodes, 400+ built in); Expressions in fields (Data paths and fixed helpers, never evaluated vs JavaScript expressions in a sandbox); AI agent control (Built-in MCP server, CLI and OpenAPI vs Via nodes and integrations); Workflow version control (Free: workflows and integrations as files vs Paid plans); Default database (SQLite in one container vs SQLite, Postgres for production).
3. **"When n8n is the better choice"** (honest section, 3 equal cards): hundreds of integrations today; branching and loops on a canvas; internal-only use where fair-code fits.
4. "Move over one workflow at a time": run both side by side; rebuild with your agent over MCP; switch the trigger.
5. FAQ (3 items: drop-in replacement? import n8n workflows? why MIT instead of fair-code?), CtaBand, footer.

Seed `zapier-alternative`, `make-alternative`, `n8n-alternative`, `ifttt-alternative`, `automatisch-alternative`, plus two topic pages on the same template: `open-source-automation-licenses` (the licence table, expanded per project) and `n8n-git-without-business-plan` (workflows and integrations as files in the free core).

### `/integrations` (Figma: integrations page)

1. Dark header: H1 "Integrations"; subhead "Every integration is a JSON manifest. Use the built-ins, or have your AI agent write a new one from an API's docs in minutes."; search field (client-side filter island; works as a plain list without JS).
2. Category tabs (All, Core, Developer, CRM, Communication, Productivity; counts from data; empty categories hidden in build).
3. 4-column grid of `IntegrationCard`s **generated at build time from `integrations/*/manifest.json`** (name, description, `N triggers · M actions`, category tile colour, badge). Ends with a dashed "Add your own" card linking to the manifest spec.
4. Dark banner "Missing an integration?" with the copyable agent prompt: "Write a Trigloop manifest for the Acme API from its OpenAPI spec, validate it, and install it."
5. Each card links to `/integrations/<id>` (simple generated page: description, triggers/actions with their fields rendered read-only by SchemaForm, and the raw manifest).

### `/agents` (Figma: agents page)

1. Dark hero: chip "MCP server built in"; H1 "Let your AI agent run your automations"; subhead about MCP server, CLI and OpenAPI; prompt card with `claude mcp add trigloop -- npx @trigloop/mcp --url http://localhost:4000`, Primary "Copy command", link "Other clients: Codex, Cursor, VS Code →".
2. "From prompt to running workflow" (3 cards): paste one prompt → approve connections → review and switch on.
3. "Everything in the UI, available to agents": table of MCP tools (generated from the MCP server's tool list at build time; see doc 05 § Agent interface).
4. "Agents get power, not your passwords" (3 cards): scoped API tokens; human-approved credentials; full audit log.
5. CtaBand, footer.

### `/docs/*` (Figma: manifest-spec page)

Three-column docs layout: 280 px sidebar (search, groups Get started / Concepts / Integrations / Agents / Reference), content column, 240 px "On this page" TOC. Content pages render from markdown (`docs/handover/03-integration-manifest.md` for the spec). Include breadcrumb, chips ("Schema v1", "Edit on GitHub"), accent callouts, tables, Shiki code blocks and prev/next pager. Agent pages: Agent quickstart, MCP server, CLI, API tokens, llms.txt.

## Responsive rules (Figma has 1440 desktop frames only)

| Breakpoint | Behaviour |
|---|---|
| ≥ 1280 | as designed |
| 768–1279 | side padding 40; 3-col grids become 2; manifest section stacks; mockup hides sidebar; docs TOC hidden |
| < 768 | side padding 20; H1 36/42; H2 28/34; all grids 1 column; mockup shows only the stepper; tables scroll horizontally; CTAs full-width; docs sidebar becomes a menu |

Equal-height rule applies at every breakpoint where cards share a row.

## Implementation: `apps/site`

- **Astro** static output with React islands (Copy buttons, mobile menu, integrations search). Imports `@trigloop/ui` and `tokens.css`. FAQ uses `<details>`.
- **GitHub Pages:** `astro.config` sets `site: "https://tanzir71.github.io"` and `base: "/trigloop"`; every internal link goes through a `url()` helper that applies the base. Deploy with `.github/workflows/pages.yml` (`actions/upload-pages-artifact` + `actions/deploy-pages`) on push to `main` when `apps/site/**`, `integrations/**` or `docs/**` change. Add `.nojekyll`. The repo must be public (Pages on a free plan).
- Compare pages from `src/content/compare/*.json`; integrations pages from `integrations/*/manifest.json`; MCP tools table from `@trigloop/mcp`'s exported tool list; `llms.txt` from a template plus those same lists, so they can never drift.
- OG images generated at build time (satori) or exported statically.
- Scripts: `pnpm site:dev`, `pnpm site:build`. `pnpm build` includes the site.
