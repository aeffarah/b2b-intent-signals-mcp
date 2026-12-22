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
    assert.equal(initRes.result.serverInfo.version, '1.1.0');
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

test('server.json v1.1.0, package.json v1.1.0, and openapi.yaml cover all 6 B2B Actors', async () => {
  const pkgJson = JSON.parse(await fs.readFile(resolve(PKG_ROOT, 'package.json'), 'utf8'));
  const serverJson = JSON.parse(await fs.readFile(resolve(PKG_ROOT, 'server.json'), 'utf8'));
  const openApiRaw = await fs.readFile(resolve(PKG_ROOT, 'openapi.yaml'), 'utf8');

  assert.equal(pkgJson.version, '1.1.0');
  assert.equal(serverJson.version, '1.1.0');

  const expectedSlugs = [
    'hipaa-breach-security-radar',
    'legistar-prerfp-municipal-radar',
    'saas-marketplace-churn-radar',
    'cms-healthcare-ma-npi-radar',
    'sec-edgar-form-d-funded-startups-radar',
    'ats-hiring-intent-jobs-radar',
  ];

  const remoteUrl = serverJson.remotes?.[0]?.url ?? '';
  for (const slug of expectedSlugs) {
    assert.equal(
      remoteUrl.includes(`thundy/${slug}`),
      true,
      `server.json remotes[0].url missing thundy/${slug}`
    );
    assert.equal(
      openApiRaw.includes(`/v2/acts/thundy~${slug}/run-sync-get-dataset-items`),
      true,
      `openapi.yaml missing endpoint for thundy~${slug}`
    );
  }
});

test('search_newly_funded_startups_form_d routes primary Apify 201 dataset and falls back to direct SEC EDGAR XML on 404', async () => {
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

  // 2. HTTP 404 non-owner fallback to direct SEC EDGAR EFTS + XML
  const fallbackOutcome = await handleToolCall(
    {
      name: 'search_newly_funded_startups_form_d',
      arguments: { daysBack: 7, maxItems: 5 },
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
          return new Response(
            JSON.stringify({
              hits: {
                hits: [
                  {
                    _id: '0001984512-26-000001:primary_doc.xml',
                    _source: {
                      adsh: '0001984512-26-000001',
                      ciks: ['0001984512'],
                      file_date: '2026-12-20',
                      form: 'D',
                    },
                  },
                ],
              },
            }),
            { status: 200 }
          );
        }
        if (url.includes('/Archives/edgar/data/1984512/000198451226000001/primary_doc.xml')) {
          return new Response(
            `<?xml version="1.0"?>
            <edgarSubmission>
              <submissionType>D</submissionType>
              <primaryIssuer>
                <cik>0001984512</cik>
                <entityName>Nova Vector AI Inc.</entityName>
                <issuerAddress><city>Austin</city><stateOrCountry>TX</stateOrCountry></issuerAddress>
                <issuerPhoneNumber>512-555-0199</issuerPhoneNumber>
              </primaryIssuer>
              <relatedPersonsList>
                <relatedPersonInfo>
                  <relatedPersonName><firstName>Maya</firstName><lastName>Lin</lastName></relatedPersonName>
                  <relatedPersonRelationshipList><relationship>Executive Officer</relationship></relatedPersonRelationshipList>
                </relatedPersonInfo>
              </relatedPersonsList>
              <offeringData>
                <industryGroup><industryGroupType>Computers</industryGroupType></industryGroup>
                <offeringSalesAmounts>
                  <totalOfferingAmount>5000000</totalOfferingAmount>
                  <totalAmountSold>3200000</totalAmountSold>
                </offeringSalesAmounts>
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
  assert.equal(parsed.count, 1);
  assert.equal(parsed.items[0].companyName, 'Nova Vector AI Inc.');
  assert.equal(parsed.items[0].primaryExecutiveName, 'Maya Lin');
  assert.equal(parsed.items[0].totalAmountSoldUsd, 3200000);
});
