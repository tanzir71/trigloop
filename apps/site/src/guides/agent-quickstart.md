Connect a client to your own instance, give it a scoped token and ask it to build a disabled workflow for review.

## Before you connect

Follow the [quickstart](/docs/) and leave the API running. Create a token under **Settings → API tokens**. Supply it as `TRIGLOOP_TOKEN` in your client's environment. Keep it out of prompts, source files and shared configuration.

## Claude Code

Run this from the Trigloop checkout after installing dependencies. Open Claude Code in the same directory and make sure the server process inherits the token.

```sh
claude mcp add trigloop -- pnpm --silent mcp --url http://localhost:4000
```

For a checkout elsewhere, set the command to `pnpm --dir /absolute/path/to/trigloop --silent mcp --url http://localhost:4000`. See the [Claude Code MCP guide](https://code.claude.com/docs/en/mcp) for environment settings.

## Other clients

### Codex

Add the following to [Codex configuration](https://developers.openai.com/codex/mcp/) in `~/.codex/config.toml`.

```toml
[mcp_servers.trigloop]
url = "http://localhost:4000/mcp"
bearer_token_env_var = "TRIGLOOP_TOKEN"
```

### Cursor

Merge the entry below into your [local MCP configuration](https://cursor.com/docs/context/mcp).

```json
{
  "mcpServers": {
    "trigloop": {
      "url": "http://localhost:4000/mcp",
      "headers": { "Authorization": "Bearer ${env:TRIGLOOP_TOKEN}" }
    }
  }
}
```

### VS Code

Use **MCP: Add Server** from the command palette. Select HTTP, enter `http://localhost:4000/mcp` and name the server `trigloop`. Configure the Authorization header as a bearer token using a private input in your [user configuration](https://code.visualstudio.com/docs/agents/reference/mcp-configuration).

## Try a prompt

> List my integrations. Draft a disabled workflow that receives a webhook, filters out emails outside example.com and formats the name in uppercase. Show me a sample test result and send me an approval link before enabling it.

Review destinations and side effects in your browser. Enter connection credentials only on your own instance. See the [tool reference](/agents/#tools).
