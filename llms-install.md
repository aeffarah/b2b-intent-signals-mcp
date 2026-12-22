# One-Click Agent Installation Guide (`llms-install.md`)

Follow these exact steps to install and verify `b2b-intent-signals-mcp` (`v1.1.1`) for Cline, Claude Desktop, Cursor, or any MCP client.

## Requirements
- **Node.js `>= 18.0.0`** (`node --version`) — **0 external npm dependencies** (pure Node built-in `node:readline` and `fetch`).
- **`APIFY_TOKEN`** — Free or paid Apify API token from `https://console.apify.com/settings/integrations` (Free tier includes up to 10 live preview signal records per tool execution).

## Option A: Local Stdio Configuration (Recommended for Cline)

Ask the user for their `APIFY_TOKEN` (from `https://console.apify.com/settings/integrations`), then add the following entry to `mcpServers` in Cline's MCP settings JSON:

```json
{
  "mcpServers": {
    "b2b-intent-signals": {
      "command": "npx",
      "args": ["-y", "github:aeffarah/b2b-intent-signals-mcp"],
      "env": {
        "APIFY_TOKEN": "<USER_APIFY_TOKEN>"
      }
    }
  }
}
```

*(Alternative zero-network local clone option if preferred by the agent: `git clone https://github.com/aeffarah/b2b-intent-signals-mcp.git`, run `npm test`, and point `"command": "node", "args": ["/absolute/path/to/b2b-intent-signals-mcp/bin/mcp-server.mjs"]`.)*

## Option B: Zero-Install Streamable HTTP Remote (5 Public Store Radars)

If the client supports remote Streamable HTTP MCP servers (note: use Option A `npx` above if you also want the 6th tool `search_newly_funded_startups_form_d` with direct SEC EDGAR XML parsing):

```json
{
  "mcpServers": {
    "b2b-intent-signals": {
      "url": "https://mcp.apify.com?tools=thundy/ats-hiring-intent-jobs-radar,thundy/hipaa-breach-security-radar,thundy/legistar-prerfp-municipal-radar,thundy/saas-marketplace-churn-radar,thundy/cms-healthcare-ma-npi-radar",
      "headers": {
        "Authorization": "Bearer <USER_APIFY_TOKEN>"
      }
    }
  }
}
```

## Post-Install Verification Test
Call `search_hiring_intent_ats_jobs` with `{"greenhouseBoards": ["cloudflare"], "maxItems": 2}` or `search_hipaa_and_state_breaches` with `{"maxItems": 2, "enrichDomainSecurity": true}` and confirm `count >= 1` structured signal objects return.
