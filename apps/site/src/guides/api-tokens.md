Issue a separate API token to each client so you can control access and identify requests in the audit log.

## Create a token

In **Settings → API tokens**, choose a name and the minimum scopes the client needs. Copy the token once into your secret manager. If you lose it, revoke it and issue another.

| Scope | Typical use |
| --- | --- |
| `read` | Inspect workflows, integrations and run logs |
| `build` | Edit workflows and request connections |
| `run` | Test actions, start runs and request activation |

## Approve changes

Connection credentials are entered in the signed-in browser. Workflow activation requires human approval by default. The request applies to one reviewed version and expires after 24 hours. Destructive actions require separate approval.

## Audit and revoke

Filter **Settings → Audit log** by actor. Check last use in **API tokens**, then revoke any token you no longer need. A revoked token receives HTTP 401. A missing scope returns HTTP 403.
