import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { handleToolCall } from '../bin/mcp-server.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PKG_ROOT = resolve(__dirname, '..');
const SERVER_BIN = resolve(PKG_ROOT, 'bin/mcp-server.mjs');

function createMcpTestClient(extraEnv = {}) {
  const env = { ...process.env, ...extraEnv };
  if (!('APIFY_TOKEN' in extraEnv)) {
    delete env.APIFY_TOKEN;
  }

  const child = spawn(process.execPath, [SERVER_BIN], {
    env,
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  const rl = createInterface({ input: child.stdout, crlfDelay: Infinity });
  const pendingById = new Map();

  rl.on('line', (line) => {
    if (!line.trim()) return;
    const parsed = JSON.parse(line);
    if (parsed.id !== undefined && pendingById.has(parsed.id)) {
      const { resolvePromise } = pendingById.get(parsed.id);
      pendingById.delete(parsed.id);
      resolvePromise(parsed);
    }
  });

  function sendRequest(id, method, params) {
    return new Promise((resolvePromise, rejectPromise) => {
      const timer = setTimeout(() => {
        pendingById.delete(id);
        rejectPromise(new Error(`Timed out waiting for JSON-RPC response id=${id} (${method})`));
      }, 5000);

      pendingById.set(id, {
        resolvePromise: (msg) => {
          clearTimeout(timer);
          resolvePromise(msg);
        },
      });

      const payload =
        params === undefined
          ? { jsonrpc: '2.0', id, method }
          : { jsonrpc: '2.0', id, method, params };
      child.stdin.write(`${JSON.stringify(payload)}\n`);
    });
  }

  function sendNotification(method, params) {
    const payload =
      params === undefined ? { jsonrpc: '2.0', method } : { jsonrpc: '2.0', method, params };
    child.stdin.write(`${JSON.stringify(payload)}\n`);
  }

  async function close() {
    rl.close();
    child.stdin.end();
    await new Promise((resolveClose) => {
      child.once('close', resolveClose);
    });
  }

  return { sendRequest, sendNotification, close };
}

test('MCP stdio server v1.1.0 exposes all 6 B2B intent signal tools and handles missing APIFY_TOKEN gracefully', async () => {
  const client = createMcpTestClient();

  try {
    const initRes = await client.sendRequest(1, 'initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'node-test-client', version: '1.1.0' },
    });

    assert.equal(initRes.jsonrpc, '2.0');
    assert.equal(initRes.id, 1);
    assert.equal(initRes.result.protocolVersion, '2024-11-05');
    assert.equal(initRes.result.serverInfo.name, 'b2b-intent-signals-mcp');
    assert.equal(initRes.result.serverInfo.version, '1.1.1');
    assert.ok(initRes.result.capabilities.tools);

    client.sendNotification('notifications/initialized');

    const pingRes = await client.sendRequest(2, 'ping');
    assert.deepEqual(pingRes.result, {});

    const listRes = await client.sendRequest(3, 'tools/list');
    assert.ok(Array.isArray(listRes.result.tools));
    assert.equal(listRes.result.tools.length, 6);

    const toolNames = listRes.result.tools.map((t) => t.name);
    assert.deepEqual(toolNames, [
      'search_hipaa_and_state_breaches',
      'search_municipal_prerfp_contracts',
      'search_saas_competitor_churn_reviews',
      'search_healthcare_ma_and_npi_executives',
      'search_newly_funded_startups_form_d',
      'search_hiring_intent_ats_jobs',
    ]);

    for (const tool of listRes.result.tools) {
      assert.equal(tool.inputSchema.type, 'object');
      assert.ok(tool.inputSchema.properties && typeof tool.inputSchema.properties === 'object');
      assert.ok(typeof tool.description === 'string' && tool.description.length > 30);
      assert.equal('actorSlug' in tool, false, 'internal actorSlug should not leak into tools/list');
    }

    const callRes = await client.sendRequest(4, 'tools/call', {
      name: 'search_hiring_intent_ats_jobs',
      arguments: {
        greenhouseBoards: ['cloudflare'],
        maxItems: 5,
      },
    });

    assert.equal(callRes.result.isError, true);
    assert.equal(callRes.result.content[0].type, 'text');
    assert.match(callRes.result.content[0].text, /APIFY_TOKEN/);
    assert.match(callRes.result.content[0].text, /https:\/\/console\.apify\.com\/settings\/integrations/);

    const unknownToolRes = await client.sendRequest(5, 'tools/call', {
      name: 'non_existent_tool',
      arguments: {},
    });
    assert.equal(unknownToolRes.result.isError, true);
    assert.match(unknownToolRes.result.content[0].text, /Unknown tool/);

    const unknownMethodRes = await client.sendRequest(6, 'custom/unknownMethod');
    assert.equal(unknownMethodRes.error.code, -32601);
  } finally {
    await client.close();
  }
});

test('hosted/remote HTTP configs expose strictly the 5 public Store Actors (zero private-Actor 404s) while n8n Form D calls SEC EDGAR directly', async () => {
  const pkgJson = JSON.parse(await fs.readFile(resolve(PKG_ROOT, 'package.json'), 'utf8'));
  const serverJson = JSON.parse(await fs.readFile(resolve(PKG_ROOT, 'server.json'), 'utf8'));
  const openApiRaw = await fs.readFile(resolve(PKG_ROOT, 'openapi.yaml'), 'utf8');
  const llmsInstallRaw = await fs.readFile(resolve(PKG_ROOT, 'llms-install.md'), 'utf8');
  const readmeRaw = await fs.readFile(resolve(PKG_ROOT, 'README.md'), 'utf8');
  const n8nFormDRaw = await fs.readFile(
    resolve(PKG_ROOT, 'workflows/n8n-sec-form-d-funded-startups-alerts.json'),
    'utf8'
  );

  assert.equal(pkgJson.version, serverJson.version);

  const publicSlugs = [
    'hipaa-breach-security-radar',
    'legistar-prerfp-municipal-radar',
    'saas-marketplace-churn-radar',
    'cms-healthcare-ma-npi-radar',
    'ats-hiring-intent-jobs-radar',
  ];

  const remoteUrl = serverJson.remotes?.[0]?.url ?? '';
  for (const slug of publicSlugs) {
    assert.equal(
      remoteUrl.includes(`thundy/${slug}`),
      true,
      `server.json remotes[0].url missing public Actor thundy/${slug}`
    );
    assert.equal(
      openApiRaw.includes(`/v2/acts/thundy~${slug}/run-sync-get-dataset-items`),
      true,
      `openapi.yaml missing endpoint for public Actor thundy~${slug}`
    );
  }

  // Private slot-6 Actor must NOT appear on remote HTTP endpoints that bypass stdio fallback
  assert.equal(
    remoteUrl.includes('sec-edgar-form-d-funded-startups-radar'),
    false,
    'server.json remotes[0].url must not expose private Actor slug before slot #6 is public'
  );
  assert.equal(
    openApiRaw.includes('thundy~sec-edgar-form-d-funded-startups-radar'),
    false,
    'openapi.yaml must not expose private Actor endpoint that returns HTTP 404'
  );
  assert.equal(
    llmsInstallRaw.includes('thundy/sec-edgar-form-d-funded-startups-radar'),
    false,
    'llms-install.md Option B remote URL must not expose private Actor slug'
  );
  assert.equal(
    readmeRaw.includes('thundy~sec-edgar-form-d-funded-startups-radar'),
    false,
    'README.md Clay HTTP table must not expose private Actor endpoint'
  );
  assert.equal(
    n8nFormDRaw.includes('thundy~sec-edgar-form-d-funded-startups-radar'),
    false,
    'n8n Form D workflow must not call private Apify endpoint'
  );
  assert.equal(
    n8nFormDRaw.includes('https://efts.sec.gov/LATEST/search-index'),
    true,
    'n8n Form D workflow should query public SEC EDGAR EFTS directly for zero-404 reliability'
  );
});

test('search_newly_funded_startups_form_d routes primary Apify 201 dataset and falls back to full-schema direct SEC EDGAR XML (supporting >10 maxItems, <yearOfInc>, and normalized phone)', async () => {
  // 1. Primary Apify 201 response path
  const primaryOutcome = await handleToolCall(
    {
      name: 'search_newly_funded_startups_form_d',
      arguments: { daysBack: 7, maxItems: 2 },
    },
    {
      env: { APIFY_TOKEN: 'apify_api_paid_tok' },
      fetchImpl: async () =>
        new Response(
          JSON.stringify([
            {
              recordId: 'formd:0001984512-26-000001',
              companyName: 'Aegis Cloud Security, Inc.',
              totalAmountSoldUsd: 4250000,
              primaryExecutiveName: 'Elena Rostova',
            },
          ]),
          { status: 201 }
        ),
    }
  );
  assert.equal(Boolean(primaryOutcome.result.isError), false);
  const primaryParsed = JSON.parse(primaryOutcome.result.content[0].text);
  assert.equal(primaryParsed.count, 1);
  assert.equal(primaryParsed.items[0].companyName, 'Aegis Cloud Security, Inc.');

  // 2. HTTP 404 non-owner fallback to direct SEC EDGAR EFTS + XML with maxItems: 12 (>10)
  const twelveHits = Array.from({ length: 12 }, (_, idx) => {
    const suffix = String(idx + 1).padStart(6, '0');
    return {
      _id: `0001984512-26-${suffix}:primary_doc.xml`,
      _source: {
        adsh: `0001984512-26-${suffix}`,
        ciks: ['0001984512'],
        file_date: '2026-12-20',
        form: 'D',
      },
    };
  });

  const fallbackOutcome = await handleToolCall(
    {
      name: 'search_newly_funded_startups_form_d',
      arguments: { daysBack: 7, maxItems: 12 },
    },
    {
      env: { APIFY_TOKEN: 'apify_api_external_reviewer_tok' },
      fetchImpl: async (input) => {
        const url = String(input);
        if (url.includes('/v2/acts/thundy~sec-edgar-form-d-funded-startups-radar/')) {
          return new Response(JSON.stringify({ error: { type: 'record-not-found' } }), {
            status: 404,
          });
        }
        if (url.includes('/LATEST/search-index')) {
          return new Response(JSON.stringify({ hits: { hits: twelveHits } }), { status: 200 });
        }
        if (url.includes('/Archives/edgar/data/1984512/')) {
          return new Response(
            `<?xml version="1.0"?>
            <edgarSubmission>
              <submissionType>D</submissionType>
              <primaryIssuer>
                <cik>0001984512</cik>
                <entityName>Nova Vector AI Inc.</entityName>
                <entityType>Corporation</entityType>
                <yearOfInc><withinFiveYears>true</withinFiveYears><value>2024</value></yearOfInc>
                <issuerAddress><street1>100 Congress Ave</street1><city>Austin</city><stateOrCountry>TX</stateOrCountry><zipCode>78701</zipCode></issuerAddress>
                <issuerPhoneNumber>(512) 555-0199</issuerPhoneNumber>
              </primaryIssuer>
              <relatedPersonsList>
                <relatedPersonInfo>
                  <relatedPersonName><firstName>--</firstName><lastName>Maya Lin</lastName></relatedPersonName>
                  <relatedPersonRelationshipList><relationship>Executive Officer</relationship></relatedPersonRelationshipList>
                </relatedPersonInfo>
              </relatedPersonsList>
              <offeringData>
                <industryGroup><industryGroupType>Computers</industryGroupType></industryGroup>
                <issuerSize><revenueRange>Decline to Disclose</revenueRange></issuerSize>
                <federalExemptionsExclusions><item>06b</item></federalExemptionsExclusions>
                <typesOfSecuritiesOffered><isEquityType>true</isEquityType></typesOfSecuritiesOffered>
                <minimumInvestment><minimumInvestmentAccepted>25000</minimumInvestmentAccepted></minimumInvestment>
                <offeringSalesAmounts>
                  <totalOfferingAmount>5000000</totalOfferingAmount>
                  <totalAmountSold>3200000</totalAmountSold>
                  <totalRemaining>1800000</totalRemaining>
                </offeringSalesAmounts>
                <investors><totalNumberAlreadyInvested>9</totalNumberAlreadyInvested></investors>
              </offeringData>
            </edgarSubmission>`,
            { status: 200 }
          );
        }
        return new Response('Not found', { status: 404 });
      },
    }
  );

  assert.equal(Boolean(fallbackOutcome.result.isError), false);
  const parsed = JSON.parse(fallbackOutcome.result.content[0].text);
  assert.equal(parsed.count, 12, 'Fallback must honor maxItems > 10');
  assert.equal(parsed.sourceMode, 'sec-edgar-direct');
  assert.equal(parsed.items[0].companyName, 'Nova Vector AI Inc.');
  assert.equal(parsed.items[0].yearOfIncorporation, '2024');
  assert.equal(parsed.items[0].issuerPhone, '+1-512-555-0199');
  assert.equal(parsed.items[0].primaryExecutiveName, 'Maya Lin');
  assert.equal(parsed.items[0].totalAmountSoldUsd, 3200000);
  assert.equal(parsed.items[0].totalRemainingUsd, 1800000);
  assert.equal(parsed.items[0].totalInvestorsCount, 9);
  assert.ok(parsed.items[0].filingUrl.includes('-index.htm'));
  assert.ok(parsed.items[0].scrapedAt);
});

test('refresh-latest-signals renderer preserves all 3 B2B preview sections and 50-row samples have 50 clean rows', async () => {
  const { renderLatestSignalsMarkdown } = await import('../scripts/refresh-latest-signals.mjs');
  const md = renderLatestSignalsMarkdown({
    dateIso: '2026-12-22',
    formDLeads: [
      {
        filingDate: '2026-12-21',
        companyName: 'Nova Vector AI Inc.',
        industryGroupType: 'Computers',
        city: 'AUSTIN',
        state: 'TX',
        totalAmountSoldUsd: 3200000,
        primaryExecutiveName: 'Maya Lin',
        primaryExecutiveRole: 'Executive Officer',
        issuerPhone: '+1-512-555-0199',
      },
    ],
    atsJobs: [
      {
        companyName: 'Cloudflare',
        atsProvider: 'GREENHOUSE',
        title: 'Senior Security Engineer',
        buyingIntentDepartment: 'SECURITY_COMPLIANCE',
        detectedTechStack: ['AWS', 'Wiz'],
        salaryMinUsd: 175000,
        salaryMaxUsd: 225000,
      },
    ],
    breaches: [
      {
        entityName: 'Wild Health, LLC',
        source: 'CA_AG',
        state: 'CA',
        breachSubmittedDate: '2026-12-18',
        securityPosture: { mailProvider: 'Microsoft 365', dmarcPolicy: 'none', spoofingRisk: 'HIGH' },
      },
    ],
  });

  assert.match(md, /## 1\. Newly Funded Startups/);
  assert.match(md, /## 2\. Multi-ATS Hiring-Intent/);
  assert.match(md, /## 3\. HIPAA & State AG Data Breaches/);

  const formDSample = JSON.parse(
    await fs.readFile(
      resolve(PKG_ROOT, 'samples/sec-edgar-form-d-funded-startups-radar-sample-50.json'),
      'utf8'
    )
  );
  const atsSample = JSON.parse(
    await fs.readFile(resolve(PKG_ROOT, 'samples/ats-hiring-intent-jobs-radar-sample-50.json'), 'utf8')
  );
  assert.equal(formDSample.length, 50, 'SEC Form D 50-row sample must contain 50 rows');
  assert.equal(atsSample.length, 50, 'Multi-ATS 50-row sample must contain 50 rows');
  assert.equal(
    formDSample.some((row) => row.yearOfIncorporation !== null),
    true,
    'SEC Form D sample must populate non-null yearOfIncorporation from <yearOfInc>'
  );
  assert.equal(
    formDSample.some((row) => String(row.primaryExecutiveName || '').startsWith('--')),
    false,
    'SEC Form D sample must not contain unstripped "--" placeholder prefixes in primaryExecutiveName'
  );
});
