One JSON file describes an integration’s authentication, fields, operations and sample data. Trigloop uses it to build forms and agent tools.

## Start with an example

Copy the [Notely example](https://github.com/tanzir71/trigloop/blob/main/fixtures/new-integration/manifest.json) to `integrations/notely/manifest.json`. The folder must match the manifest ID. Give each operation a stable key.

## Connect an account

Define credential fields in `auth.fields`, mark secret values and use `auth.apply` to attach them to requests. Set a safe read operation for `auth.test`. Never save real credentials in a manifest.

## Validate and install

```sh
pnpm validate:integrations
```

Correct errors at the JSON paths shown, then restart the API and worker. Open Integrations to inspect the generated form and use the mock service for the first test. Explore [installed examples](/integrations/) or download the [JSON Schema](/schema/manifest-v1.json).
