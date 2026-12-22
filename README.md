# B2B Intent Signals MCP Server, OpenAPI 3.1 & RevOps Toolkit (`v1.1.0`)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Node.js >= 18](https://img.shields.io/badge/node-%3E%3D18.0.0-brightgreen.svg)](./package.json)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-success.svg)](./package.json)
[![MCP Compatible](https://img.shields.io/badge/MCP-Stdio%20%26%20Hosted%20HTTP-purple.svg)](https://mcp.apify.com)
[![OpenAPI 3.1](https://img.shields.io/badge/OpenAPI-3.1-009688.svg)](./openapi.yaml)
[![Glama MCP Server](https://glama.ai/mcp/servers/aeffarah/b2b-intent-signals-mcp/badges/score.svg)](https://glama.ai/mcp/servers/aeffarah/b2b-intent-signals-mcp)

Zero-dependency **Model Context Protocol (MCP)** server, **OpenAPI 3.1 Action Spec** (Custom GPTs / Dify / Relevance AI / CrewAI), and ready-to-import **Clay.com / n8n** workflow toolkit exposing **six deterministic, high-ACV B2B buying-intent radars**:

1. **SEC EDGAR Form D Newly Funded Startups + Executive Direct Phone Numbers**
2. **Greenhouse, Lever & Ashby Hiring-Intent & 45+ SaaS/Cloud Tech-Stack Job Signals**
3. **Federal HIPAA & State AG Data Breaches + Live DNS/DMARC Security Posture**
4. **CMS Healthcare M&A (Change of Ownership), Fines & NPPES NPI Executive Direct Phone Numbers**
5. **Municipal & City Council Pre-RFP Budgets (1,000+ US Cities, 3–9 Months Before BidNet)**
6. **B2B SaaS Marketplaces & 1–3 Star Competitor Churn-Intent Reviews**

Every signal returns compact, pre-scored JSON (~250–350 tokens per lead—zero raw HTML noise) with built-in **`onlyNewSinceLastRun: true`** state deduplication so recurring schedules never double-pay or emit stale leads.

> **Browse Real 50-Row Live Output Samples First (No Login / No Email Gate):**
> - **Live Daily Snapshot Table:** [`LATEST_SIGNALS.md`](./LATEST_SIGNALS.md)
> - **SEC Form D Newly Funded Startups (50 rows):** [CSV](./samples/sec-edgar-form-d-funded-startups-radar-sample-50.csv) | [JSON](./samples/sec-edgar-form-d-funded-startups-radar-sample-50.json)
> - **Multi-ATS Hiring-Intent & Tech-Stack Jobs (50 rows):** [CSV](./samples/ats-hiring-intent-jobs-radar-sample-50.csv) | [JSON](./samples/ats-hiring-intent-jobs-radar-sample-50.json)
> - **HIPAA & CA AG Breaches + Live DMARC (50 rows):** [CSV](./samples/hipaa-breach-security-radar-sample-50.csv) | [JSON](./samples/hipaa-breach-security-radar-sample-50.json)
> - **CMS Healthcare M&A + NPI Executive Phones (50 rows):** [CSV](./samples/cms-healthcare-ma-npi-radar-sample-50.csv) | [JSON](./samples/cms-healthcare-ma-npi-radar-sample-50.json)
> - **Municipal Pre-RFP Council Budgets (50 rows):** [CSV](./samples/legistar-prerfp-municipal-radar-sample-50.csv) | [JSON](./samples/legistar-prerfp-municipal-radar-sample-50.json)

---

## Included Tools & Live Apify Store Endpoints

| MCP Tool Name | Signal Domain & Enrichment | Apify Store Actor |
| :--- | :--- | :--- |
| `search_newly_funded_startups_form_d` | Real-time U.S. SEC EDGAR Form D private capital raises (`$100k–$500M+`, hedge/PE funds excluded by default) with amount sold, investor count, named **Executive Officers**, and **direct 10-digit company phone numbers**. | [thundy/sec-edgar-form-d-funded-startups-radar](https://apify.com/thundy) |
| `search_hiring_intent_ats_jobs` | Official Greenhouse, Lever (US & EU), and Ashby career APIs normalized with USD salary ranges, GTM buying-intent centers (`SECURITY_COMPLIANCE`, `REVOPS_GTM`, `DATA_AI_INFRA`), and 45+ detected SaaS/cloud tech-stack tags (`Snowflake`, `dbt`, `Kubernetes`, `Wiz`, `Clay`, `Salesforce`, `SOC 2`). | [thundy/ats-hiring-intent-jobs-radar](https://apify.com/thundy/ats-hiring-intent-jobs-radar) |
| `search_hipaa_and_state_breaches` | U.S. HHS OCR HIPAA "Wall of Shame" (`>=500` affected) + California AG breach filings enriched via live DNS-over-HTTPS (`MX`, Mimecast/Proofpoint gateway, `SPF`, `DMARC` spoofing risk, `securityGapScore`). | [thundy/hipaa-breach-security-radar](https://apify.com/thundy/hipaa-breach-security-radar) |
| `search_healthcare_ma_and_npi_executives` | Quarterly CMS Hospital & Skilled Nursing Facility Change of Ownership (`CHOW`) M&A filings and Civil Monetary Penalties automatically cross-joined in memory with NPPES NPI v2.1 **Authorized Official full name, title, and direct 10-digit phone number**. | [thundy/cms-healthcare-ma-npi-radar](https://apify.com/thundy/cms-healthcare-ma-npi-radar) |
| `search_municipal_prerfp_contracts` | Official Granicus Legistar legislative agendas, ordinances, and capital appropriations across 1,000+ US municipalities with deterministic `0-100` `preRfpScore`, extracted dollar amounts, and staff-report PDFs. | [thundy/legistar-prerfp-municipal-radar](https://apify.com/thundy/legistar-prerfp-municipal-radar) |
| `search_saas_competitor_churn_reviews` | Vendor profiles, install counts, and 1-to-3 star churn-intent reviews across Atlassian Marketplace, Salesforce AppExchange, WordPress Plugins, and VS Code Marketplace classified by churn driver (`PRICING_EXPENSIVE`, `BUGS_RELIABILITY`, `SWITCHING_COMPETITOR`). | [thundy/saas-marketplace-churn-radar](https://apify.com/thundy/saas-marketplace-churn-radar) |

> **Free Trial Included:** Create a free Apify account and copy your `APIFY_TOKEN` from [https://console.apify.com/settings/integrations](https://console.apify.com/settings/integrations). Free-tier runs return up to **10 live preview signal records per execution** so you can test MCP prompts, Clay tables, and n8n webhooks risk-free.

---

## Quick Start 1: Zero-Install Hosted MCP (`mcp.apify.com`)

No local runtime required. Mount the B2B signal radars simultaneously in **Claude Desktop**, **Cursor**, **Windsurf**, or the **OpenAI Agents SDK** via Apify's hosted Streamable HTTP MCP gateway:

```json
{
  "mcpServers": {
    "b2b-intent-signals": {
      "url": "https://mcp.apify.com?tools=thundy/ats-hiring-intent-jobs-radar,thundy/hipaa-breach-security-radar,thundy/legistar-prerfp-municipal-radar,thundy/saas-marketplace-churn-radar,thundy/cms-healthcare-ma-npi-radar,thundy/sec-edgar-form-d-funded-startups-radar",
      "headers": {
        "Authorization": "Bearer <APIFY_TOKEN>"
      }
    }
  }
}
```

---

## Quick Start 2: Local Stdio MCP (`npx` — Zero Dependencies)

Runs on Node.js `>=18` with **zero external npm dependencies** (pure built-in `node:readline` + `fetch`).

### Claude Desktop (`claude_desktop_config.json`) & Cursor (`.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "b2b-intent-signals": {
      "command": "npx",
      "args": ["-y", "github:aeffarah/b2b-intent-signals-mcp"],
      "env": {
        "APIFY_TOKEN": "apify_api_YOUR_TOKEN_HERE"
      }
    }
  }
}
```

### Claude Code CLI

```bash
claude mcp add b2b-intent-signals -e APIFY_TOKEN=apify_api_YOUR_TOKEN_HERE -- npx -y github:aeffarah/b2b-intent-signals-mcp
```

### Example Prompts to Try Immediately

- *"Find operating startups in California and New York that filed SEC Form D raises over $1,000,000 in the last 14 days along with their Executive Officer names and direct phone numbers."*
- *"Scan Cloudflare, Datadog, Linear, and Ramp career boards for Security, RevOps, or Data Engineering roles and list their published salary ranges and detected SaaS/cloud tech stacks."*
- *"Find recent HHS HIPAA and California AG data breaches affecting at least 5,000 individuals where the organization's live DMARC spoofing risk is still HIGH."*
- *"Scan Seattle, Austin, Boston, and Denver city council filings for cybersecurity, ERP, or cloud software budget appropriations with a pre-RFP score above 35."*
- *"List recent Florida and Texas nursing home Change of Ownership (CHOW) M&A filings and CMS fines along with each Authorized Official's name, title, and direct phone number."*

---

## Quick Start 3: OpenAPI 3.1 Action Import (Custom GPTs, Dify, Relevance AI, CrewAI)

Paste or import [`openapi.yaml`](./openapi.yaml) (`https://raw.githubusercontent.com/aeffarah/b2b-intent-signals-mcp/main/openapi.yaml`) into any OpenAPI-compatible agent builder and set **Authentication -> Bearer (`<APIFY_TOKEN>`)**.

---

## Quick Start 4: Clay.com HTTP API Signal Tables

Every radar exposes a single synchronous JSON endpoint compatible with **Clay.com HTTP API** sources and enrichment columns (`POST`, `Content-Type: application/json`, `Authorization: Bearer <APIFY_TOKEN>`):

| Signal Table | Clay `POST` Endpoint | Recommended JSON Body |
| :--- | :--- | :--- |
| **Multi-ATS Hiring & Tech Stack** | `https://api.apify.com/v2/acts/thundy~ats-hiring-intent-jobs-radar/run-sync-get-dataset-items` | `{"greenhouseBoards":["cloudflare","datadog","stripe"],"ashbyOrganizations":["linear","ramp"],"buyingIntentDepartments":["SECURITY_COMPLIANCE","REVOPS_GTM","DATA_AI_INFRA"],"maxItems":100}` |
| **SEC Form D Funded Startups** | `https://api.apify.com/v2/acts/thundy~sec-edgar-form-d-funded-startups-radar/run-sync-get-dataset-items` | `{"daysBack":14,"minAmountSoldUsd":1000000,"excludeInvestmentFunds":true,"maxItems":100}` |
| **HIPAA & AG Breaches + DMARC** | `https://api.apify.com/v2/acts/thundy~hipaa-breach-security-radar/run-sync-get-dataset-items` | `{"sources":["HHS_OCR","CA_AG"],"enrichDomainSecurity":true,"minIndividualsAffected":1000,"maxItems":100}` |
| **CMS Healthcare M&A + NPI Phones** | `https://api.apify.com/v2/acts/thundy~cms-healthcare-ma-npi-radar/run-sync-get-dataset-items` | `{"signalTypes":["SNF_CHOW","HOSPITAL_CHOW","NURSING_HOME_PENALTIES"],"state":"FL","maxItems":100}` |
| **Municipal Pre-RFP Budgets** | `https://api.apify.com/v2/acts/thundy~legistar-prerfp-municipal-radar/run-sync-get-dataset-items` | `{"cities":["seattle","chicago","austin","boston","denver"],"minPreRfpScore":35,"includeAttachments":true,"maxItems":100}` |
| **SaaS Competitor Churn** | `https://api.apify.com/v2/acts/thundy~saas-marketplace-churn-radar/run-sync-get-dataset-items` | `{"marketplaces":["ATLASSIAN","SALESFORCE_APPEXCHANGE","WORDPRESS","VSCODE"],"searchQuery":"crm","maxRatingForChurn":2,"maxItems":100}` |

---

## Quick Start 5: Ready-to-Import n8n Daily Delta Workflows (`./workflows/`)

Import any JSON template from [`./workflows/`](./workflows/) directly into **n8n** (**Workflows -> Import from File**) and set `APIFY_TOKEN` + `SLACK_OR_CRM_WEBHOOK_URL`:

1. [`workflows/n8n-ats-hiring-intent-tech-stack-alerts.json`](./workflows/n8n-ats-hiring-intent-tech-stack-alerts.json) — *Greenhouse, Lever & Ashby Hiring-Intent + Tech-Stack GTM Alerts*
2. [`workflows/n8n-sec-form-d-funded-startups-alerts.json`](./workflows/n8n-sec-form-d-funded-startups-alerts.json) — *SEC Form D Newly Funded Startups ($1M+) + Executive Direct Phones*
3. [`workflows/n8n-hipaa-breach-dmarc-cyber-alerts.json`](./workflows/n8n-hipaa-breach-dmarc-cyber-alerts.json) — *HIPAA & State AG Data Breaches with High DMARC Spoofing Risk*
4. [`workflows/n8n-cms-healthcare-ma-npi-executive-leads.json`](./workflows/n8n-cms-healthcare-ma-npi-executive-leads.json) — *CMS Healthcare M&A (CHOW) & Fines + NPI Executive Direct Phones*
5. [`workflows/n8n-municipal-prerfp-budget-capture.json`](./workflows/n8n-municipal-prerfp-budget-capture.json) — *Pre-RFP City Council Budgets Months Before BidNet*

---

## Glama MCP Directory & Online Inspector

Listed on Glama at **[https://glama.ai/mcp/servers/aeffarah/b2b-intent-signals-mcp](https://glama.ai/mcp/servers/aeffarah/b2b-intent-signals-mcp)** where you can:
- Browse all 6 B2B buying-intent tool schemas and inspect the server's quality & security score.
- Test the server online before local installation using **[Glama MCP Inspector](https://glama.ai/mcp/inspector)**.

---

## Local Verification

```bash
npm test
# or directly:
node --test ./test/mcp-server.test.mjs
```

## License

MIT — see [`LICENSE`](./LICENSE).
