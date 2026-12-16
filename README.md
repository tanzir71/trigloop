# Trigloop

Self-hosted workflow automation under the MIT licence. A trigger starts a sequence of steps.
One JSON manifest describes each integration for both people and agents.

## Development

Install Node.js 22 and pnpm 10. Run `pnpm install` and `pnpm dev` from the repository root.
See [progress](PROGRESS.md) for which services are implemented and [the build plan](docs/handover/07-milestones.md) for acceptance checks.

```sh
pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm check:no-bespoke
pnpm validate:integrations
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the DCO and development guidelines.
