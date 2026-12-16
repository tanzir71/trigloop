The Trigloop CLI uses the same REST API as the editor. Run it from the checkout with a scoped token in TRIGLOOP_TOKEN.

## Check your connection

```sh
pnpm --silent trigloop doctor --json
pnpm --silent trigloop integrations ls --json
pnpm --silent trigloop workflows ls --json
```

The default origin is `http://localhost:4000`. Set `TRIGLOOP_URL` to use a different instance. The optional `login` command saves credentials on the local machine. Use it only on a trusted device.

## Apply a workflow

```sh
pnpm --silent trigloop workflows apply fixtures/demo.json --json
```

A file with an existing workflow ID updates that workflow. Omit the ID to create a new one. Replace the example ID below with the value from the response.

```sh
pnpm --silent trigloop workflows test WORKFLOW_ID --json
pnpm --silent trigloop workflows enable WORKFLOW_ID --json
pnpm --silent trigloop runs ls WORKFLOW_ID --json
```

Test steps can call real services. Review each request before testing. If activation returns an approval link, open it in a signed-in browser.

## Validate a manifest

```sh
pnpm --silent trigloop integrations validate fixtures/new-integration/manifest.json --json
```

Use `integrations install` with the same path to request installation after validation.
