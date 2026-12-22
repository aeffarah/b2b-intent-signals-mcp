#!/usr/bin/env node
import fs from 'node:fs/promises';
import process from 'node:process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fetchDirectFormDFallback } from '../bin/mcp-server.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PKG_ROOT = resolve(__dirname, '..');

function formatMoney(lead) {
  if (typeof lead.totalAmountSoldUsd === 'number' && lead.totalAmountSoldUsd > 0) {
    return `$${lead.totalAmountSoldUsd.toLocaleString('en-US')}`;
  }
  if (typeof lead.totalOfferingAmountUsd === 'number' && lead.totalOfferingAmountUsd > 0) {
    return `$${lead.totalOfferingAmountUsd.toLocaleString('en-US')} (offered)`;
  }
  return 'Indefinite';
}

function formatSalary(job) {
  if (typeof job.salaryMinUsd === 'number') {
    const max = typeof job.salaryMaxUsd === 'number' ? job.salaryMaxUsd : job.salaryMinUsd;
    return `$${job.salaryMinUsd.toLocaleString('en-US')}–$${max.toLocaleString('en-US')}`;
  }
  return 'Unlisted';
}

export function selectDiverseAtsPreview(atsJobs = [], limit = 6) {
  const picked = [];
  const usedIds = new Set();
  const preferredDepts = [
    'SECURITY_COMPLIANCE',
    'DATA_AI_INFRA',
    'REVOPS_GTM',
    'ENGINEERING_CLOUD',
    'FINANCE_LEGAL',
  ];
  for (const dept of preferredDepts) {
    const match =
      atsJobs.find(
        (j) =>
          !usedIds.has(j.recordId || j.title) &&
          j.buyingIntentDepartment === dept &&
          (j.detectedTechStack?.length ?? 0) >= 2 &&
          j.salaryMinUsd !== null
      ) ||
      atsJobs.find(
        (j) => !usedIds.has(j.recordId || j.title) && j.buyingIntentDepartment === dept
      );
    if (match) {
      usedIds.add(match.recordId || match.title);
      picked.push(match);
    }
    if (picked.length >= limit) return picked;
  }
  for (const j of atsJobs) {
    const key = j.recordId || j.title;
    if (usedIds.has(key)) continue;
    usedIds.add(key);
    picked.push(j);
    if (picked.length >= limit) break;
  }
  return picked;
}

export function renderLatestSignalsMarkdown({
  dateIso,
  formDLeads = [],
  atsJobs = [],
  breaches = [],
}) {
  const previewJobs = selectDiverseAtsPreview(atsJobs, 6);
  const lines = [
    '# Live B2B Buying-Intent Signals Preview (`v1.1.1`)',
    '',
    `Last Refreshed: \`${dateIso}\` — Full historical, filtered & daily-deduplicated APIs on **[Apify Store (\`thundy\`)](https://apify.com/thundy)** and **Hosted MCP (\`mcp.apify.com\`)**.`,
    '',
    '## 1. Newly Funded Startups + Direct Executive Phones (`search_newly_funded_startups_form_d`)',
    '',
    '| Filing Date | Startup | Sector | Location | Amount Raised | Primary Executive | Direct Phone |',
    '|---|---|---|---|---:|---|---|',
    ...formDLeads.slice(0, 6).map((lead) => {
      const loc = [lead.city, lead.state].filter(Boolean).join(', ') || 'US';
      const exec = lead.primaryExecutiveName
        ? `${lead.primaryExecutiveName} (${lead.primaryExecutiveRole || 'Executive'})`
        : '—';
      return `| \`${lead.filingDate}\` | **${lead.companyName}** | ${lead.industryGroupType || 'Operating Startup'} | ${loc} | ${formatMoney(lead)} | ${exec} | \`${lead.issuerPhone || 'N/A'}\` |`;
    }),
    '',
    '## 2. Multi-ATS Hiring-Intent & Tech-Stack Signals (`thundy/ats-hiring-intent-jobs-radar`)',
    '',
    '| Company | ATS | Open Role | Buying Center | Detected Tech Stack | Salary Range |',
    '|---|---|---|---|---|---|',
    ...previewJobs.map((j) => {
      const stack = (j.detectedTechStack || []).slice(0, 5).join(', ') || '—';
      return `| **${j.companyName}** | \`${j.atsProvider}\` | ${j.title} | \`${j.buyingIntentDepartment}\` | ${stack} | ${formatSalary(j)} |`;
    }),
    '',
    '## 3. HIPAA & State AG Data Breaches + Live DMARC Risk (`thundy/hipaa-breach-security-radar`)',
    '',
    '| Entity | Registry | State | Submitted | Mail Host | DMARC Policy | Spoofing Risk |',
    '|---|---|---|---|---|---|---|',
    ...breaches.slice(0, 6).map((b) => {
      const host =
        b.securityPosture?.emailProvider || b.securityPosture?.mailProvider || 'Unknown / Custom';
      const dmarc = b.securityPosture?.dmarcPolicy || 'missing';
      const risk = b.securityPosture?.spoofingRisk || 'HIGH';
      return `| **${b.entityName}** | \`${b.source}\` | ${b.state || 'US'} | \`${b.breachSubmittedDate || '—'}\` | ${host} | \`${dmarc}\` | **${risk}** |`;
    }),
    '',
  ];

  return lines.join('\n');
}

async function callPublicApifyActor(slug, body, token) {
  const res = await fetch(`https://api.apify.com/v2/acts/thundy~${slug}/run-sync-get-dataset-items`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(180_000),
  });
  if (!res.ok) return [];
  return res.json();
}

async function main() {
  const token = (process.env.APIFY_TOKEN || '').trim();
  const formDLeads = await fetchDirectFormDFallback({
    daysBack: 14,
    minAmountSoldUsd: 1_000_000,
    excludeInvestmentFunds: true,
    maxItems: 6,
  });

  let atsJobs = [];
  let breaches = [];
  if (token) {
    [atsJobs, breaches] = await Promise.all([
      callPublicApifyActor('ats-hiring-intent-jobs-radar', { maxItems: 30 }, token),
      callPublicApifyActor(
        'hipaa-breach-security-radar',
        { maxItems: 6, enrichDomainSecurity: true },
        token
      ),
    ]);
  }

  if (atsJobs.length === 0) {
    atsJobs = JSON.parse(
      await fs.readFile(resolve(PKG_ROOT, 'samples/ats-hiring-intent-jobs-radar-sample-50.json'), 'utf8')
    );
  }
  if (breaches.length === 0) {
    breaches = JSON.parse(
      await fs.readFile(resolve(PKG_ROOT, 'samples/hipaa-breach-security-radar-sample-50.json'), 'utf8')
    ).slice(0, 6);
  }

  if (formDLeads.length === 0 || atsJobs.length === 0 || breaches.length === 0) {
    process.exit(0);
  }

  const markdown = renderLatestSignalsMarkdown({
    dateIso: new Date().toISOString().slice(0, 10),
    formDLeads,
    atsJobs,
    breaches,
  });
  await fs.writeFile(resolve(PKG_ROOT, 'LATEST_SIGNALS.md'), markdown, 'utf8');
}

const isMain =
  Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  main().catch((err) => {
    process.stderr.write(`${err instanceof Error ? err.stack : String(err)}\n`);
    process.exit(1);
  });
}
