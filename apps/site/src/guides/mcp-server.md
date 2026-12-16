The MCP server exposes workflow operations and integration actions through Streamable HTTP and standard input and output.

## Choose a transport

Send MCP requests to `/mcp` on the running instance. Include an Authorization bearer header on every request. Use HTTPS outside localhost. For stdio, start this command from the checkout with `TRIGLOOP_TOKEN` set.

```sh
pnpm --silent mcp --url http://localhost:4000
```

## Discover tools

The [reference](/agents/#tools) lists the platform tools. Connected accounts provide additional tools named after the integration and action. Select a connection ID when more than one account is available. Destructive actions return an approval link.

## Read resources

| URI | Contents |
| --- | --- |
| `trigloop://manifest-schema` | JSON Schema for integration manifests |
| `trigloop://docs/manifest-spec` | Markdown authoring reference |
| `trigloop://integrations/{id}` | Installed manifest |

Use the `build_workflow` prompt for a guided start. When a tool returns an approval link, share it with the account owner and check the decision using `get_approval`.
