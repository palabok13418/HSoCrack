import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createWebServer } from '../src/web/server.js';

test('serves the web health endpoint and member space page', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-'));
  const server = createWebServer({ store: undefined, env: { WEB_APP_DATA_FILE: path.join(directory, 'webapp.json') } });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const baseUrl = 'http://127.0.0.1:' + server.address().port;
  const health = await fetch(baseUrl + '/healthz');
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { ok: true, service: 'hsocrack-web' });

  const page = await fetch(baseUrl + '/');
  assert.equal(page.status, 200);
  assert.match(await page.text(), /HSoCrack · Member Space/);
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/);

  const missing = await fetch(baseUrl + '/not-a-route');
  assert.equal(missing.status, 404);
});

test('keeps Discord sign-in disabled until private credentials and an allowlist exist', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-auth-'));
  const server = createWebServer({ env: { WEB_APP_DATA_FILE: path.join(directory, 'webapp.json') } });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const response = await fetch('http://127.0.0.1:' + server.address().port + '/auth/discord');
  assert.equal(response.status, 503);
  assert.match(await response.text(), /Discord sign-in needs private OAuth/);
});
