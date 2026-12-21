# B2B Intent Signals MCP Server & RevOps Toolkit

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Node.js >= 18](https://img.shields.io/badge/node-%3E%3D18.0.0-brightgreen.svg)](./package.json)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-success.svg)](./package.json)
[![MCP Compatible](https://img.shields.io/badge/MCP-Stdio%20%26%20Hosted%20HTTP-purple.svg)](https://mcp.apify.com)

Zero-dependency **Model Context Protocol (MCP)** server and ready-to-import **Clay.com / n8n** workflow toolkit exposing **four deterministic, high-ACV B2B buying-intent radars**:

1. **Federal HIPAA & State AG Data Breaches + Live DNS/DMARC Security Posture**
2. **Municipal & City Council Pre-RFP Budgets (1,000+ US Cities, 3–9 Months Before BidNet)**
3. **B2B SaaS Marketplaces & 1–3 Star Competitor Churn-Intent Reviews**
4. **CMS Healthcare M&A (Change of Ownership), Fines & NPPES NPI Executive Direct Phone Numbers**

Every signal returns compact, pre-scored JSON (~250–350 tokens per lead—zero raw HTML noise) with built-in **`onlyNewSinceLastRun: true`** state deduplication so recurring schedules never double-pay or emit stale leads.

---

## Included Tools & Live Apify Store Endpoints

| MCP Tool Name | Signal Domain & Enrichment | Apify Store Actor |
| :--- | :--- | :--- |
| `search_hipaa_and_state_breaches` | U.S. HHS OCR HIPAA "Wall of Shame" (`>=500` affected) + California AG breach filings enriched via live DNS-over-HTTPS (`MX`, Mimecast/Proofpoint gateway, `SPF`, `DMARC` spoofing risk, `securityGapScore`). | [thundy/hipaa-breach-security-radar](https://apify.com/thundy/hipaa-breach-security-radar) |
| `search_municipal_prerfp_contracts` | Official Granicus Legistar legislative agendas, ordinances, and capital appropriations across 1,000+ US municipalities with deterministic `0-100` `preRfpScore`, extracted dollar amounts, and staff-report PDFs. | [thundy/legistar-prerfp-municipal-radar](https://apify.com/thundy/legistar-prerfp-municipal-radar) |
| `search_saas_competitor_churn_reviews` | Vendor profiles, install counts, and 1-to-3 star churn-intent reviews across Atlassian Marketplace, Salesforce AppExchange, WordPress Plugins, and VS Code Marketplace classified by churn driver (`PRICING_EXPENSIVE`, `BUGS_RELIABILITY`, `SWITCHING_COMPETITOR`). | [thundy/saas-marketplace-churn-radar](https://apify.com/thundy/saas-marketplace-churn-radar) |
| `search_healthcare_ma_and_npi_executives` | Quarterly CMS Hospital & Skilled Nursing Facility Change of Ownership (`CHOW`) M&A filings and Civil Monetary Penalties automatically cross-joined in memory with NPPES NPI v2.1 **Authorized Official full name, title, and direct 10-digit phone number**. | [thundy/cms-healthcare-ma-npi-radar](https://apify.com/thundy/cms-healthcare-ma-npi-radar) |

> **Free Trial Included:** Create a free Apify account and copy your `APIFY_TOKEN` from [https://console.apify.com/settings/integrations](https://console.apify.com/settings/integrations). Free-tier runs return up to **10 live preview signal records per execution** so you can test MCP prompts, Clay tables, and n8n webhooks risk-free.

---

## Quick Start 1: Zero-Install Hosted MCP (`mcp.apify.com`)

No local runtime required. Mount all four B2B signal radars simultaneously in **Claude Desktop**, **Cursor**, **Windsurf**, or the **OpenAI Agents SDK** via Apify's hosted Streamable HTTP MCP gateway:

```json
{
  "mcpServers": {
    "b2b-intent-signals": {
      "url": "https://mcp.apify.com?tools=thundy/hipaa-breach-security-radar,thundy/legistar-prerfp-municipal-radar,thundy/saas-marketplace-churn-radar,thundy/cms-healthcare-ma-npi-radar",
      "headers": {
        "Authorization": "Bearer <APIFY_TOKEN>"
      }
    }
  }
}
```

---

## Quick Start 2: Local Stdio MCP (`npx b2b-intent-signals-mcp`)

This package runs on Node.js `>=18` with **zero external npm dependencies** (pure built-in `node:readline` + `fetch`).

### Claude Desktop (`claude_desktop_config.json`) & Cursor (`.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "b2b-intent-signals": {
      "command": "npx",
      "args": ["-y", "b2b-intent-signals-mcp"],
      "env": {
        "APIFY_TOKEN": "apify_api_YOUR_TOKEN_HERE"
      }
    }
  }
}
```

### Claude Code CLI

```bash
claude mcp add b2b-intent-signals -e APIFY_TOKEN=apify_api_YOUR_TOKEN_HERE -- npx -y b2b-intent-signals-mcp
```

### Example Prompts to Try Immediately

- *"Find recent HHS HIPAA and California AG data breaches affecting at least 5,000 individuals where the organization's live DMARC spoofing risk is still HIGH."*
- *"Scan Seattle, Austin, Boston, and Denver city council filings for cybersecurity, ERP, or cloud software budget appropriations with a pre-RFP score above 35."*
- *"Pull 1-star and 2-star churn reviews for 'jira sync' across Atlassian Marketplace and summarize the top broken integrations and pricing complaints."*
- *"List recent Florida and Texas nursing home Change of Ownership (CHOW) M&A filings and CMS fines along with each Authorized Official's name, title, and direct phone number."*

---

## Quick Start 3: Clay.com HTTP API Signal Tables

Every radar exposes a single synchronous JSON endpoint compatible with **Clay.com HTTP API** sources and enrichment columns:

- **Method:** `POST`
- **Headers:** `Content-Type: application/json` and `Authorization: Bearer <APIFY_TOKEN>` (or `?token=<APIFY_TOKEN>` query parameter)

| Signal Table | Clay `POST` Endpoint | Recommended JSON Body |
| :--- | :--- | :--- |
| **HIPAA & AG Breaches + DMARC** | `https://api.apify.com/v2/acts/thundy~hipaa-breach-security-radar/run-sync-get-dataset-items` | `{"sources":["HHS_OCR","CA_AG"],"enrichDomainSecurity":true,"minIndividualsAffected":1000,"maxItems":100}` |
| **Municipal Pre-RFP Budgets** | `https://api.apify.com/v2/acts/thundy~legistar-prerfp-municipal-radar/run-sync-get-dataset-items` | `{"cities":["seattle","chicago","austin","boston","denver"],"minPreRfpScore":35,"includeAttachments":true,"maxItems":100}` |
| **SaaS Competitor Churn** | `https://api.apify.com/v2/acts/thundy~saas-marketplace-churn-radar/run-sync-get-dataset-items` | `{"marketplaces":["ATLASSIAN","SALESFORCE_APPEXCHANGE","WORDPRESS","VSCODE"],"searchQuery":"crm","maxRatingForChurn":2,"maxItems":100}` |
| **CMS Healthcare M&A + NPI Phones** | `https://api.apify.com/v2/acts/thundy~cms-healthcare-ma-npi-radar/run-sync-get-dataset-items` | `{"signalTypes":["SNF_CHOW","HOSPITAL_CHOW","NURSING_HOME_PENALTIES"],"state":"FL","maxItems":100}` |

---

## Quick Start 4: n8n Daily Delta Workflow (`onlyNewSinceLastRun: true`)

Import [`workflows/n8n-daily-b2b-intent-signals.json`](./workflows/n8n-daily-b2b-intent-signals.json) directly into **n8n** (**Workflows -> Import from File**):

1. **Daily 07:00 Schedule Trigger** fires once every 24 hours.
2. **HTTP Request (`thundy~hipaa-breach-security-radar`)** runs with `"onlyNewSinceLastRun": true` and `"enrichDomainSecurity": true` so Apify's persistent Key-Value Store (`signal-factory-state`) suppresses previously seen disclosures—you **only receive and pay for brand-new filings since yesterday**.
3. **Filter High-Risk DMARC Posture** isolates breached entities with `securityPosture.spoofingRisk === "HIGH"`.
4. **Slack / CRM Webhook Output** posts formatted executive lead cards directly to Slack, Clay Webhooks, HubSpot, or Salesforce.

Set two n8n environment variables (`APIFY_TOKEN` and `SLACK_OR_CRM_WEBHOOK_URL`) and activate the workflow.

---

## Registry Manifests & Local Verification

- **Official MCP Registry:** [`server.json`](./server.json) (`io.github.aeffarah/b2b-intent-signals-mcp`)
- **Smithery Registry:** [`smithery.yaml`](./smithery.yaml)
- **Automated Stdio Protocol Test Suite:**

```bash
npm test
# or directly:
node --test ./test/mcp-server.test.mjs
```

## License

MIT — see [`LICENSE`](./LICENSE).
