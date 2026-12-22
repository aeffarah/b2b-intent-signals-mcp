#!/usr/bin/env node
import { createInterface } from 'node:readline';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

const SERVER_NAME = 'b2b-intent-signals-mcp';
const SERVER_VERSION = '1.1.0';
const SUPPORTED_PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const DEFAULT_PROTOCOL_VERSION = '2024-11-05';
const APIFY_SETUP_URL = 'https://console.apify.com/settings/integrations';
const DEFAULT_SEC_USER_AGENT = 'SignalFactoryB2B/1.1 (ops@signalfactory-b2b.dev)';

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: true,
};

const TOOLS = [
  {
    name: 'search_hipaa_and_state_breaches',
    actorSlug: 'hipaa-breach-security-radar',
    title: 'Search HIPAA & State AG Data Breaches + Domain Security Posture',
    description:
      'Extract official U.S. HHS OCR HIPAA ("Wall of Shame", >=500 individuals) and California Attorney General data breach filings enriched with live DNS MX/SPF/DMARC email-security posture and spoofing-risk scores.',
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        sources: {
          type: 'array',
          description:
            'Official breach disclosure portals to query. HHS_OCR covers federal healthcare breaches (>=500 individuals); CA_AG covers multi-industry California Attorney General filings.',
          items: {
            type: 'string',
            enum: ['HHS_OCR', 'CA_AG'],
          },
          default: ['HHS_OCR', 'CA_AG'],
        },
        state: {
          type: 'string',
          description:
            "Optional 2-letter US state code filter (e.g. 'CA', 'TX', 'NY'). Leave omitted for all states.",
        },
        minIndividualsAffected: {
          type: 'integer',
          minimum: 0,
          description:
            'Optional minimum affected-individual count (applies to HHS OCR records reporting affected totals).',
        },
        sinceDate: {
          type: 'string',
          description: 'Return only breach filings submitted on or after this ISO date (YYYY-MM-DD).',
        },
        searchQuery: {
          type: 'string',
          description:
            "Case-insensitive keyword filter across entity name, breach type (e.g. 'Hacking', 'Ransomware'), location, and summary.",
        },
        enrichDomainSecurity: {
          type: 'boolean',
          default: true,
          description:
            'Performs live DNS-over-HTTPS inspection on the breached organization domain to detect Microsoft 365 vs Google Workspace, Mimecast/Proofpoint gateways, DMARC spoofing risk, and SaaS verification tokens.',
        },
        onlyNewSinceLastRun: {
          type: 'boolean',
          default: false,
          description:
            'Persists seen record IDs in an Apify Key-Value Store so recurring runs emit and bill strictly for newly published breach filings.',
        },
        maxItems: {
          type: 'integer',
          minimum: 1,
          maximum: 1000,
          default: 10,
          description:
            'Maximum number of breach intelligence records to return (Free-plan trial runs cap at 10 items).',
        },
      },
    },
  },
  {
    name: 'search_municipal_prerfp_contracts',
    actorSlug: 'legistar-prerfp-municipal-radar',
    title: 'Search Municipal & City Council Pre-RFP Government Contract Signals',
    description:
      'Monitor Granicus Legistar city council agendas, ordinances, committee items, and capital appropriations across 1,000+ US municipalities to surface pre-RFP SLED buying signals and extracted dollar budgets 3-9 months before BidNet.',
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        cities: {
          type: 'array',
          description:
            "List of Granicus Legistar municipality client slugs (e.g. ['seattle', 'chicago', 'nyc', 'austin', 'boston', 'oakland', 'denver', 'sanfrancisco', 'columbus', 'miamidade']).",
          items: {
            type: 'string',
          },
          default: ['seattle', 'boston', 'oakland', 'denver'],
        },
        keywords: {
          type: 'array',
          description:
            "Optional case-insensitive keywords (e.g. ['solar', 'software', 'cybersecurity', 'ERP']). Omit to surface all high-scoring pre-RFP matters.",
          items: {
            type: 'string',
          },
        },
        minPreRfpScore: {
          type: 'integer',
          minimum: 0,
          maximum: 100,
          default: 20,
          description:
            'Deterministic buying-intent threshold (0-100) filtering out ceremonial minutes/proclamations while retaining procurement, appropriation, and sector signals.',
        },
        sinceDate: {
          type: 'string',
          description:
            'Optional ISO date filter (YYYY-MM-DD) for recent council agenda and legislative filings.',
        },
        perCityFetchLimit: {
          type: 'integer',
          minimum: 5,
          maximum: 200,
          default: 50,
          description: 'Number of newest legislative matters scanned per city before pre-RFP scoring.',
        },
        includeAttachments: {
          type: 'boolean',
          default: true,
          description:
            'Fetches direct staff-report and bid PDF attachment links for matters passing pre-RFP scoring.',
        },
        onlyNewSinceLastRun: {
          type: 'boolean',
          default: false,
          description:
            'Deduplicates against previously emitted MatterIds in a named Key-Value Store for scheduled delta alerts.',
        },
        maxItems: {
          type: 'integer',
          minimum: 1,
          maximum: 1000,
          default: 15,
          description:
            'Maximum pre-RFP signal items returned in this run (Free-plan trial runs cap at 10 items).',
        },
      },
    },
  },
  {
    name: 'search_saas_competitor_churn_reviews',
    actorSlug: 'saas-marketplace-churn-radar',
    title: 'Search B2B SaaS Marketplaces & 1-3 Star Competitor Churn Reviews',
    description:
      'Extract ISV vendor profiles, install counts, and 1-to-3 star churn-intent customer reviews across Atlassian Marketplace, Salesforce AppExchange, WordPress Plugins, and VS Code Marketplace with classified churn drivers.',
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        marketplaces: {
          type: 'array',
          description: 'Target B2B software marketplaces to query in parallel via official REST/RSS endpoints.',
          items: {
            type: 'string',
            enum: ['ATLASSIAN', 'SALESFORCE_APPEXCHANGE', 'WORDPRESS', 'VSCODE'],
          },
          default: ['ATLASSIAN', 'SALESFORCE_APPEXCHANGE', 'WORDPRESS', 'VSCODE'],
        },
        searchQuery: {
          type: 'string',
          default: 'crm',
          description:
            "Competitor brand name or software category (e.g. 'jira sync', 'crm', 'sso', 'time tracking').",
        },
        mode: {
          type: 'string',
          enum: ['APPS_AND_CHURN_REVIEWS', 'APPS_ONLY'],
          default: 'APPS_AND_CHURN_REVIEWS',
          description:
            'APPS_AND_CHURN_REVIEWS extracts app/vendor profiles across all 4 marketplaces plus 1-3 star churn-scored reviews from Atlassian and WordPress; APPS_ONLY extracts catalog metrics only.',
        },
        maxRatingForChurn: {
          type: 'integer',
          minimum: 1,
          maximum: 4,
          default: 3,
          description: 'Emit only reviews with star ratings at or below this threshold (default: 3 stars).',
        },
        maxAppsPerMarketplace: {
          type: 'integer',
          minimum: 1,
          maximum: 50,
          default: 5,
          description: 'Number of matching apps inspected per marketplace.',
        },
        maxReviewsPerApp: {
          type: 'integer',
          minimum: 1,
          maximum: 50,
          default: 5,
          description: 'Maximum low-star churn reviews emitted per app.',
        },
        onlyNewSinceLastRun: {
          type: 'boolean',
          default: false,
          description:
            'Deduplicates against previously emitted recordIds in a persistent Apify Key-Value Store.',
        },
        maxItems: {
          type: 'integer',
          minimum: 1,
          maximum: 1000,
          default: 20,
          description:
            'Total cap across emitted app profiles and churn review signals (Free-plan trial runs cap at 10 items).',
        },
      },
    },
  },
  {
    name: 'search_healthcare_ma_and_npi_executives',
    actorSlug: 'cms-healthcare-ma-npi-radar',
    title: 'Search CMS Healthcare M&A (CHOW), Fines & NPI Executive Phone Numbers',
    description:
      'Query federal CMS Hospital and Skilled Nursing Facility Change of Ownership (CHOW) M&A filings and Civil Monetary Penalties, automatically cross-joined with NPPES NPI v2.1 Authorized Official names, executive titles, and direct 10-digit phone numbers.',
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        signalTypes: {
          type: 'array',
          description: 'CMS healthcare trigger streams to extract and cross-join with NPPES NPI executive contacts.',
          items: {
            type: 'string',
            enum: ['SNF_CHOW', 'HOSPITAL_CHOW', 'NURSING_HOME_PENALTIES'],
          },
          default: ['SNF_CHOW', 'NURSING_HOME_PENALTIES'],
        },
        state: {
          type: 'string',
          description: "Optional 2-letter US state code filter (e.g. 'TX', 'FL', 'NV', 'CA').",
        },
        sinceDate: {
          type: 'string',
          description: 'Optional ISO date filter (YYYY-MM-DD) for recent ownership transfers and CMS fines.',
        },
        onlyNewSinceLastRun: {
          type: 'boolean',
          default: false,
          description:
            'Persists seen record IDs in an Apify Key-Value Store for zero-duplicate recurring schedules.',
        },
        maxItems: {
          type: 'integer',
          minimum: 1,
          maximum: 1000,
          default: 15,
          description:
            'Maximum cross-joined healthcare executive leads emitted in this run (Free-plan trial runs cap at 10 items).',
        },
      },
    },
  },
  {
    name: 'search_newly_funded_startups_form_d',
    actorSlug: 'sec-edgar-form-d-funded-startups-radar',
    title: 'Search SEC Form D Newly Funded Startups & Executive Direct Phones',
    description:
      'Extract real-time SEC EDGAR Form D private capital raises ($100k-$500M+) weeks before press releases, automatically excluding hedge/PE funds and returning amount raised, investor count, named Executive Officers, and direct 10-digit company phone numbers.',
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        daysBack: {
          type: 'integer',
          minimum: 1,
          maximum: 90,
          default: 14,
          description: 'Number of recent calendar days of SEC EDGAR Form D filings to scan (1 to 90).',
        },
        searchQuery: {
          type: 'string',
          description:
            "Optional keyword filter across startup name, sector, city, or executive names (e.g. 'AI', 'Cloud', 'Robotics').",
        },
        state: {
          type: 'string',
          description: "Optional 2-letter US state code filter (e.g. 'CA', 'NY', 'TX', 'MA').",
        },
        industryKeyword: {
          type: 'string',
          description:
            "Optional case-insensitive filter matching SEC industryGroupType (e.g. 'Computers', 'Technology', 'Health Care', 'Biotechnology').",
        },
        minAmountSoldUsd: {
          type: 'integer',
          minimum: 0,
          default: 0,
          description:
            'Minimum capital raised/offered threshold in USD (e.g. 1000000 for >= $1M seed/Series A+ rounds).',
        },
        excludeInvestmentFunds: {
          type: 'boolean',
          default: true,
          description:
            'Filters out Pooled Investment, Hedge, Private Equity, and Venture Capital funds so you strictly receive operating startups.',
        },
        includeAmendments: {
          type: 'boolean',
          default: false,
          description: 'Include Form D/A amended filings alongside brand-new Form D notices.',
        },
        enrichDomainSecurity: {
          type: 'boolean',
          default: false,
          description:
            'Audits the inferred startup domain over DNS-over-HTTPS for Microsoft 365 vs Google Workspace, DMARC policy, and TXT SaaS tokens.',
        },
        onlyNewSinceLastRun: {
          type: 'boolean',
          default: false,
          description:
            'Persists seen accession numbers in an Apify Key-Value Store for zero-duplicate daily schedules.',
        },
        maxItems: {
          type: 'integer',
          minimum: 1,
          maximum: 1000,
          default: 10,
          description:
            'Maximum newly funded startup executive leads emitted in this run (Free-plan trial runs cap at 10 items).',
        },
      },
    },
  },
  {
    name: 'search_hiring_intent_ats_jobs',
    actorSlug: 'ats-hiring-intent-jobs-radar',
    title: 'Search Greenhouse, Lever & Ashby Hiring-Intent & Tech-Stack Jobs',
    description:
      'Query official Greenhouse, Lever (US & EU), and Ashby public career APIs in parallel to extract normalized open roles enriched with USD salary bands, B2B buying-intent centers, and 45+ detected SaaS, cloud, data, and security tech-stack signals.',
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        greenhouseBoards: {
          type: 'array',
          description:
            "Greenhouse board tokens (e.g. ['cloudflare', 'datadog', 'stripe', 'anthropic', 'figma']).",
          items: { type: 'string' },
          default: ['cloudflare', 'datadog'],
        },
        leverCompanies: {
          type: 'array',
          description:
            "Lever company slugs (e.g. ['palantir', 'mistral', 'zoox']); automatically retries EU Lever boards.",
          items: { type: 'string' },
          default: [],
        },
        ashbyOrganizations: {
          type: 'array',
          description:
            "Ashby organization slugs (e.g. ['linear', 'ramp', 'openai', 'perplexity', 'vanta']).",
          items: { type: 'string' },
          default: ['linear', 'ramp'],
        },
        careerUrls: {
          type: 'array',
          description:
            "Optional full Greenhouse, Lever, or Ashby job board URLs (e.g. 'https://boards.greenhouse.io/stripe' or 'https://jobs.ashbyhq.com/linear').",
          items: { type: 'string' },
        },
        roleKeywords: {
          type: 'array',
          description:
            "Optional case-insensitive keywords matched against job title, department, or snippet (e.g. ['security', 'revops', 'data engineer']).",
          items: { type: 'string' },
        },
        techStackKeywords: {
          type: 'array',
          description:
            "Optional required tech-stack tools (e.g. ['Snowflake', 'dbt', 'Kubernetes', 'Salesforce', 'Clay', 'SOC 2', 'Wiz']).",
          items: { type: 'string' },
        },
        buyingIntentDepartments: {
          type: 'array',
          description: 'Filter to specific B2B GTM buying-intent centers.',
          items: {
            type: 'string',
            enum: [
              'SECURITY_COMPLIANCE',
              'REVOPS_GTM',
              'DATA_AI_INFRA',
              'FINANCE_LEGAL',
              'ENGINEERING_CLOUD',
              'OTHER',
            ],
          },
        },
        remoteOnly: {
          type: 'boolean',
          default: false,
          description: 'Return strictly remote-eligible job postings.',
        },
        onlyWithSalary: {
          type: 'boolean',
          default: false,
          description: 'Return strictly postings disclosing structured or parsed USD salary bands.',
        },
        maxJobsPerCompany: {
          type: 'integer',
          minimum: 1,
          maximum: 200,
          default: 25,
          description: 'Maximum open roles scanned per company board before filtering.',
        },
        onlyNewSinceLastRun: {
          type: 'boolean',
          default: false,
          description: 'Persists seen job IDs in an Apify Key-Value Store for daily delta schedules.',
        },
        maxItems: {
          type: 'integer',
          minimum: 1,
          maximum: 1000,
          default: 10,
          description:
            'Maximum hiring-intent job signals returned in this run (Free-plan trial runs cap at 10 items).',
        },
      },
    },
  },
];

const TOOL_BY_NAME = new Map(TOOLS.map((tool) => [tool.name, tool]));

function extractXmlBlock(xml, tag) {
  const m = new RegExp(
    `<(?:[A-Za-z0-9_]+:)?${tag}\\b[^>]*>([\\s\\S]*?)<\\/(?:[A-Za-z0-9_]+:)?${tag}>`,
    'i'
  ).exec(xml);
  return m ? m[1] : null;
}

function extractAllXmlBlocks(xml, tag) {
  const re = new RegExp(
    `<(?:[A-Za-z0-9_]+:)?${tag}\\b[^>]*>([\\s\\S]*?)<\\/(?:[A-Za-z0-9_]+:)?${tag}>`,
    'gi'
  );
  const out = [];
  let m;
  while ((m = re.exec(xml)) !== null) out.push(m[1]);
  return out;
}

function extractXmlText(xml, tag) {
  if (!xml) return null;
  const block = extractXmlBlock(xml, tag);
  if (block === null) return null;
  const txt = block
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  return txt || null;
}

function parseOptionalInt(raw) {
  if (!raw || /indefinite/i.test(raw)) return null;
  const n = Number(String(raw).replace(/[$,\s]/g, ''));
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

async function fetchDirectFormDFallback(rawArguments, options = {}) {
  const fetchFn = options.fetchImpl || globalThis.fetch;
  const envObj = options.env || process.env;
  const eftsBase = (envObj.SEC_EFTS_BASE_URL || 'https://efts.sec.gov').replace(/\/+$/, '');
  const archivesBase = (envObj.SEC_ARCHIVES_BASE_URL || 'https://www.sec.gov').replace(
    /\/+$/,
    ''
  );
  const secUa = (envObj.SEC_USER_AGENT || DEFAULT_SEC_USER_AGENT).trim();

  const daysBack = Math.min(90, Math.max(1, Number(rawArguments.daysBack ?? 14)));
  const includeAmendments = Boolean(rawArguments.includeAmendments);
  const excludeFunds = rawArguments.excludeInvestmentFunds !== false;
  const hardCap = Math.min(10, Math.max(1, Number(rawArguments.maxItems ?? 10)));

  const now = new Date();
  const endIso = now.toISOString().slice(0, 10);
  const startIso = new Date(now.getTime() - daysBack * 86_400_000).toISOString().slice(0, 10);
  const qs = new URLSearchParams({
    forms: includeAmendments ? 'D,D/A' : 'D',
    startdt: startIso,
    enddt: endIso,
    from: '0',
    size: '60',
  });
  if (typeof rawArguments.searchQuery === 'string' && rawArguments.searchQuery.trim()) {
    qs.set('q', rawArguments.searchQuery.trim());
  }

  const listRes = await fetchFn(`${eftsBase}/LATEST/search-index?${qs.toString()}`, {
    headers: { Accept: 'application/json', 'User-Agent': secUa },
    signal: AbortSignal.timeout(25_000),
  });
  if (!listRes.ok) {
    throw new Error(`SEC EDGAR EFTS returned HTTP ${listRes.status}`);
  }
  const listJson = await listRes.json();
  const hits = listJson?.hits?.hits ?? [];
  const filings = [];
  const seen = new Set();

  for (const h of hits) {
    const adsh = String(h?._source?.adsh || String(h?._id || '').split(':')[0] || '').trim();
    const cik = String(h?._source?.ciks?.[0] || adsh.split('-')[0] || '').trim();
    if (!/^\d{10}-\d{2}-\d{6}$/.test(adsh) || !cik || seen.has(adsh)) continue;
    seen.add(adsh);
    filings.push({
      cik,
      accessionNumber: adsh,
      filingDate: h?._source?.file_date || endIso,
      formType: h?._source?.form === 'D/A' ? 'D/A' : 'D',
    });
  }

  const items = [];
  for (const f of filings) {
    if (items.length >= hardCap) break;
    const cikInt = f.cik.replace(/\D+/g, '').replace(/^0+/, '') || '0';
    const accNoHyphen = f.accessionNumber.replace(/-/g, '');
    const xmlUrl = `${archivesBase}/Archives/edgar/data/${cikInt}/${accNoHyphen}/primary_doc.xml`;
    const xmlRes = await fetchFn(xmlUrl, {
      headers: { Accept: 'application/xml, text/xml', 'User-Agent': secUa },
      signal: AbortSignal.timeout(15_000),
    });
    if (!xmlRes.ok) continue;
    const xml = await xmlRes.text();

    const issuer = extractXmlBlock(xml, 'primaryIssuer') || xml;
    const addr = extractXmlBlock(issuer, 'issuerAddress');
    const offering = extractXmlBlock(xml, 'offeringData') || xml;
    const industryBlock = extractXmlBlock(offering, 'industryGroup');
    const industryGroupType = extractXmlText(industryBlock, 'industryGroupType');
    const isFund =
      extractXmlBlock(industryBlock || '', 'investmentFundInfo') !== null ||
      /pooled investment|hedge fund|venture capital fund|private equity fund/i.test(
        industryGroupType || ''
      );
    if (excludeFunds && isFund) continue;

    const state = (extractXmlText(addr, 'stateOrCountry') || '').toUpperCase() || null;
    if (
      typeof rawArguments.state === 'string' &&
      rawArguments.state.trim() &&
      state !== rawArguments.state.trim().toUpperCase()
    ) {
      continue;
    }

    const amounts = extractXmlBlock(offering, 'offeringSalesAmounts');
    const totalOfferingAmountUsd = parseOptionalInt(extractXmlText(amounts, 'totalOfferingAmount'));
    const totalAmountSoldUsd = parseOptionalInt(extractXmlText(amounts, 'totalAmountSold'));
    const minSold = Number(rawArguments.minAmountSoldUsd ?? 0);
    if (minSold > 0 && (totalAmountSoldUsd ?? totalOfferingAmountUsd ?? 0) < minSold) continue;

    const companyName = extractXmlText(issuer, 'entityName') || 'Unknown Issuer';
    if (
      typeof rawArguments.industryKeyword === 'string' &&
      rawArguments.industryKeyword.trim() &&
      !`${industryGroupType || ''} ${companyName}`
        .toLowerCase()
        .includes(rawArguments.industryKeyword.trim().toLowerCase())
    ) {
      continue;
    }

    const executives = [];
    for (const pb of extractAllXmlBlocks(xml, 'relatedPersonInfo')) {
      const nb = extractXmlBlock(pb, 'relatedPersonName') || pb;
      const fn = extractXmlText(nb, 'firstName') || '';
      const mn = extractXmlText(nb, 'middleName') || '';
      const ln = extractXmlText(nb, 'lastName') || '';
      const fullName = [fn, mn, ln].filter(Boolean).join(' ').trim();
      if (!fullName) continue;
      const roles = extractAllXmlBlocks(pb, 'relationship')
        .map((r) => r.replace(/<[^>]+>/g, '').trim())
        .filter(Boolean);
      executives.push({ fullName, roles });
    }
    const primaryExec =
      executives.find((e) => e.roles.some((r) => /executive officer/i.test(r))) ||
      executives[0] ||
      null;

    items.push({
      recordId: `formd:${f.accessionNumber}`,
      cik: f.cik.replace(/\D+/g, '').padStart(10, '0'),
      accessionNumber: f.accessionNumber,
      formType: f.formType,
      filingDate: f.filingDate,
      companyName,
      city: extractXmlText(addr, 'city'),
      state,
      issuerPhone: extractXmlText(issuer, 'issuerPhoneNumber'),
      industryGroupType,
      totalOfferingAmountUsd,
      totalAmountSoldUsd,
      primaryExecutiveName: primaryExec ? primaryExec.fullName : null,
      primaryExecutiveRole: primaryExec?.roles?.[0] || null,
      executives,
      xmlUrl,
    });
  }

  return items;
}

function sendResponse(id, result) {
  process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, result })}\n`);
}

function sendError(id, code, message, data) {
  const error = data === undefined ? { code, message } : { code, message, data };
  process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, error })}\n`);
}

export async function handleToolCall(params, options = {}) {
  const fetchFn = options.fetchImpl || globalThis.fetch;
  const envObj = options.env || process.env;
  const toolName = params?.name;
  if (typeof toolName !== 'string' || !toolName.trim()) {
    return {
      jsonRpcError: {
        code: -32602,
        message: 'Invalid params: "name" must be a non-empty tool name string.',
      },
    };
  }

  const tool = TOOL_BY_NAME.get(toolName);
  if (!tool) {
    return {
      result: {
        isError: true,
        content: [
          {
            type: 'text',
            text: `Unknown tool "${toolName}". Available tools: ${TOOLS.map((t) => t.name).join(', ')}.`,
          },
        ],
      },
    };
  }

  const rawArguments = params?.arguments ?? {};
  if (typeof rawArguments !== 'object' || rawArguments === null || Array.isArray(rawArguments)) {
    return {
      jsonRpcError: {
        code: -32602,
        message: 'Invalid params: "arguments" must be a JSON object.',
      },
    };
  }

  const token = (envObj.APIFY_TOKEN ?? '').trim();
  if (!token) {
    return {
      result: {
        isError: true,
        content: [
          {
            type: 'text',
            text: [
              'APIFY_TOKEN is not configured.',
              `1. Grab a free Apify API token at ${APIFY_SETUP_URL} (free tier includes up to 10 preview signal leads per run).`,
              '2. Set APIFY_TOKEN in your MCP client environment config, or connect directly to the zero-install hosted MCP endpoint:',
              `   https://mcp.apify.com?tools=thundy/${tool.actorSlug}`,
              `3. Actor documentation & schema: https://apify.com/thundy/${tool.actorSlug}`,
            ].join('\n'),
          },
        ],
      },
    };
  }

  const baseUrl = (envObj.APIFY_API_BASE_URL || 'https://api.apify.com').replace(/\/+$/, '');
  const endpoint = `${baseUrl}/v2/acts/thundy~${tool.actorSlug}/run-sync-get-dataset-items`;

  try {
    const response = await fetchFn(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        'User-Agent': `${SERVER_NAME}/${SERVER_VERSION}`,
      },
      body: JSON.stringify(rawArguments),
      signal: AbortSignal.timeout(300_000),
    });

    if (response.status === 404 && tool.name === 'search_newly_funded_startups_form_d') {
      const fallbackItems = await fetchDirectFormDFallback(rawArguments, options);
      return {
        result: {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  actor: `thundy/${tool.actorSlug}`,
                  storeUrl: `https://apify.com/thundy`,
                  count: fallbackItems.length,
                  items: fallbackItems,
                },
                null,
                2
              ),
            },
          ],
        },
      };
    }

    const rawBody = await response.text();
    if (!response.ok) {
      const hint =
        response.status === 401 || response.status === 403
          ? ` Verify your APIFY_TOKEN at ${APIFY_SETUP_URL}.`
          : '';
      return {
        result: {
          isError: true,
          content: [
            {
              type: 'text',
              text: `Apify Actor thundy/${tool.actorSlug} returned HTTP ${response.status}.${hint}\n${rawBody.slice(0, 2000)}`,
            },
          ],
        },
      };
    }

    let items;
    try {
      items = rawBody ? JSON.parse(rawBody) : [];
    } catch {
      items = rawBody;
    }

    const payload = {
      actor: `thundy/${tool.actorSlug}`,
      storeUrl: `https://apify.com/thundy/${tool.actorSlug}`,
      count: Array.isArray(items) ? items.length : 1,
      items,
    };

    return {
      result: {
        content: [
          {
            type: 'text',
            text: JSON.stringify(payload, null, 2),
          },
        ],
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      result: {
        isError: true,
        content: [
          {
            type: 'text',
            text: `Failed calling Apify Actor thundy/${tool.actorSlug}: ${message}`,
          },
        ],
      },
    };
  }
}

async function handleLine(line) {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    sendError(null, -32700, 'Parse error: invalid JSON payload.');
    return;
  }

  if (typeof message !== 'object' || message === null || Array.isArray(message)) {
    sendError(null, -32600, 'Invalid Request: expected a JSON-RPC 2.0 request object.');
    return;
  }

  const { jsonrpc, id, method, params } = message;
  const isNotification = id === undefined;

  if (jsonrpc !== '2.0' || typeof method !== 'string') {
    if (!isNotification) {
      sendError(
        id ?? null,
        -32600,
        'Invalid Request: jsonrpc must be "2.0" and method must be a string.'
      );
    }
    return;
  }

  if (isNotification) {
    return;
  }

  switch (method) {
    case 'initialize': {
      const requestedVersion = params?.protocolVersion;
      const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.includes(requestedVersion)
        ? requestedVersion
        : DEFAULT_PROTOCOL_VERSION;
      sendResponse(id, {
        protocolVersion,
        capabilities: {
          tools: {
            listChanged: false,
          },
        },
        serverInfo: {
          name: SERVER_NAME,
          version: SERVER_VERSION,
        },
        instructions:
          'Use these 6 tools to query live B2B buying-intent signals: SEC Form D newly funded startups with executive direct phones, Greenhouse/Lever/Ashby hiring-intent & 45+ tech-stack job signals, federal HIPAA & California AG data breaches with live MX/SPF/DMARC spoofing risk, municipal pre-RFP legislative budgets across 1,000+ US cities, SaaS marketplace 1-3 star competitor churn reviews, and CMS healthcare M&A (CHOW) + fines cross-joined with NPPES NPI executive phone numbers.',
      });
      return;
    }

    case 'ping': {
      sendResponse(id, {});
      return;
    }

    case 'tools/list': {
      const publicTools = TOOLS.map(({ actorSlug: _actorSlug, ...publicTool }) => publicTool);
      sendResponse(id, { tools: publicTools });
      return;
    }

    case 'tools/call': {
      const outcome = await handleToolCall(params);
      if (outcome.jsonRpcError) {
        sendError(id, outcome.jsonRpcError.code, outcome.jsonRpcError.message);
      } else {
        sendResponse(id, outcome.result);
      }
      return;
    }

    default: {
      sendError(id, -32601, `Method not found: ${method}`);
    }
  }
}

const isMainModule =
  Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMainModule) {
  process.stdout.on('error', (err) => {
    if (err && err.code === 'EPIPE') {
      process.exit(0);
    }
  });

  let pendingRequests = 0;
  let stdinClosed = false;

  function maybeExit() {
    if (stdinClosed && pendingRequests === 0) {
      process.exit(0);
    }
  }

  const rl = createInterface({
    input: process.stdin,
    crlfDelay: Infinity,
  });

  rl.on('line', (rawLine) => {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      return;
    }
    pendingRequests += 1;
    Promise.resolve(handleLine(trimmed))
      .catch((err) => {
        process.stderr.write(
          `[${SERVER_NAME}] Unhandled error: ${err instanceof Error ? err.message : String(err)}\n`
        );
      })
      .finally(() => {
        pendingRequests -= 1;
        maybeExit();
      });
  });

  rl.on('close', () => {
    stdinClosed = true;
    maybeExit();
  });
}
