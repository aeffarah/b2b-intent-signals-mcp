import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SERVER_BIN = resolve(__dirname, '../bin/mcp-server.mjs');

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

      const payload = params === undefined ? { jsonrpc: '2.0', id, method } : { jsonrpc: '2.0', id, method, params };
      child.stdin.write(`${JSON.stringify(payload)}\n`);
    });
  }

  function sendNotification(method, params) {
    const payload = params === undefined ? { jsonrpc: '2.0', method } : { jsonrpc: '2.0', method, params };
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

test('MCP stdio server handles initialize, notifications/initialized, ping, tools/list (4 tools), and missing APIFY_TOKEN graceful error', async () => {
  const client = createMcpTestClient();

  try {
    // 1. initialize
    const initRes = await client.sendRequest(1, 'initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'node-test-client', version: '1.0.0' },
    });

    assert.equal(initRes.jsonrpc, '2.0');
    assert.equal(initRes.id, 1);
    assert.equal(initRes.result.protocolVersion, '2024-11-05');
    assert.equal(initRes.result.serverInfo.name, 'b2b-intent-signals-mcp');
    assert.equal(initRes.result.serverInfo.version, '1.0.0');
    assert.ok(initRes.result.capabilities.tools);

    // 2. notifications/initialized (must not emit a response or disrupt subsequent calls)
    client.sendNotification('notifications/initialized');

    // 3. ping
    const pingRes = await client.sendRequest(2, 'ping');
    assert.deepEqual(pingRes.result, {});

    // 4. tools/list -> must expose all 4 B2B intent signal tools with clean JSON Schemas
    const listRes = await client.sendRequest(3, 'tools/list');
    assert.ok(Array.isArray(listRes.result.tools));
    assert.equal(listRes.result.tools.length, 4);

    const toolNames = listRes.result.tools.map((t) => t.name);
    assert.deepEqual(toolNames, [
      'search_hipaa_and_state_breaches',
      'search_municipal_prerfp_contracts',
      'search_saas_competitor_churn_reviews',
      'search_healthcare_ma_and_npi_executives',
    ]);

    for (const tool of listRes.result.tools) {
      assert.equal(tool.inputSchema.type, 'object');
      assert.ok(tool.inputSchema.properties && typeof tool.inputSchema.properties === 'object');
      assert.ok(typeof tool.description === 'string' && tool.description.length > 30);
      assert.equal('actorSlug' in tool, false, 'internal actorSlug should not leak into tools/list');
    }

    // 5. tools/call without APIFY_TOKEN -> graceful MCP tool error with setup link
    const callRes = await client.sendRequest(4, 'tools/call', {
      name: 'search_hipaa_and_state_breaches',
      arguments: {
        sources: ['HHS_OCR', 'CA_AG'],
        state: 'TX',
        enrichDomainSecurity: true,
        maxItems: 5,
      },
    });

    assert.equal(callRes.result.isError, true);
    assert.equal(callRes.result.content[0].type, 'text');
    assert.match(callRes.result.content[0].text, /APIFY_TOKEN/);
    assert.match(callRes.result.content[0].text, /https:\/\/console\.apify\.com\/settings\/integrations/);

    // 6. Unknown tool name -> graceful MCP tool error
    const unknownToolRes = await client.sendRequest(5, 'tools/call', {
      name: 'non_existent_tool',
      arguments: {},
    });
    assert.equal(unknownToolRes.result.isError, true);
    assert.match(unknownToolRes.result.content[0].text, /Unknown tool/);

    // 7. Unknown JSON-RPC method -> -32601 Method not found
    const unknownMethodRes = await client.sendRequest(6, 'custom/unknownMethod');
    assert.equal(unknownMethodRes.error.code, -32601);
  } finally {
    await client.close();
  }
});
