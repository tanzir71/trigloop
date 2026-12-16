# 08: Git and delivery protocol

## Preconditions (check before M0, and stop with a clear message if any fails)

```bash
git --version
gh --version
gh auth status          # must be logged in, with the repo scope
node --version          # >= 22
pnpm --version          # >= 9 (enable with: corepack enable)
```

## Creating the repo (M0)

Work in a new folder `trigloop/`, a sibling of `handover/`. Never work inside `handover/`.

```bash
mkdir trigloop && cd trigloop
git init -b main
# ... scaffold M0 ...
git add -A
git commit -m "M0: repository bootstrap"
git tag m0
gh repo create trigloop --public --source . --remote origin --push   # public: GitHub Pages serves the site from it
git push origin --tags
```

If `trigloop` already exists on the account, **do not** overwrite or force-push it. Create `trigloop-mvp` instead, and record that in `DECISIONS.md`.

## Per-milestone loop

```bash
git pull --ff-only origin main          # stay current (CI or a human may have pushed)
# ... build the milestone ...
pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm check:no-bespoke
# update PROGRESS.md
git add -A
git commit -m "M<N>: <title>"
git tag m<N>
git push origin main --follow-tags
```

- Small intermediate commits within a milestone are fine and encouraged (`M<N>: add queue lease`). Push them too, as long as the gate passes at each push. The **tag** marks the point where the milestone is complete.
- **Never** use `--force`, `--no-verify` or history rewrites on `main`.
- If a push is rejected because `main` moved, run `git pull --rebase origin main`, re-run the gate, and push.
- If CI fails after a push, fix it as the very next commit (`M<N>: fix CI …`) before starting the next milestone.

## GitHub Pages (M11)

The site deploys from `.github/workflows/pages.yml` with `actions/configure-pages`, `actions/upload-pages-artifact` (path `apps/site/dist`) and `actions/deploy-pages`. Set the Pages source to "GitHub Actions" (`gh api -X POST repos/{owner}/trigloop/pages -f build_type=workflow`, or `PUT` if it exists). The public URL is `https://<owner>.github.io/trigloop/`; the owner is `tanzir71`.

Because the repo is public from M0, double-check `.gitignore` and never commit `.env` files, databases or tokens.

## Commit hygiene

- Never commit `.env`, `*.db`, `*.sqlite`, `node_modules`, `dist`, `coverage`, `playwright-report` or `test-results`. Set up `.gitignore` in M0.
- Never commit real credentials. The only values allowed are the mock-service test keys (`test-key`, `mock-client-id`, and so on).

## Reporting

After each milestone, append to `PROGRESS.md` (template in `handover/templates/PROGRESS.md`): the date, the milestone, its tag, the commit SHA, what shipped, test counts, deviations (with links to DECISIONS entries), and known gaps.
