import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createActivityServer } from '../src/services/activity-server.js';

async function withServer(run) {
  const distDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-activity-'));
  fs.mkdirSync(path.join(distDir, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(distDir, 'index.html'), '<!doctype html><div id="root"></div><script type="module" src="/assets/app-12345678.js"></script>');
  fs.writeFileSync(path.join(distDir, 'assets', 'app-12345678.js'), 'console.log("BitChord");');
  const server = createActivityServer({ distDir });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  try {
    const address = server.address();
    await run('http://127.0.0.1:' + address.port);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    fs.rmSync(distDir, { recursive: true, force: true });
  }
}

test('serves the built BitChord frontend instead of nesting another iframe', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(baseUrl + '/');
    const html = await response.text();
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') || '', /text\/html/);
    assert.match(html, /id="root"/);
    assert.match(html, /assets\/app-12345678\.js/);
    assert.doesNotMatch(html, /bitchord-8bw\.pages\.dev/);
    assert.equal(response.headers.get('content-security-policy'), null);
  });
});

test('serves Vite assets and falls back to the app shell for client routes', async () => {
  await withServer(async (baseUrl) => {
    const asset = await fetch(baseUrl + '/assets/app-12345678.js');
    assert.equal(asset.status, 200);
    assert.match(asset.headers.get('content-type') || '', /javascript/);
    assert.match(asset.headers.get('cache-control') || '', /immutable/);
    assert.match(await asset.text(), /BitChord/);

    const route = await fetch(baseUrl + '/invite/ABC123');
    assert.equal(route.status, 200);
    assert.match(await route.text(), /id="root"/);
  });
});

test('supports health checks and safe method/path handling', async () => {
  await withServer(async (baseUrl) => {
    const health = await fetch(baseUrl + '/healthz');
    assert.equal(health.status, 200);
    assert.equal(await health.text(), 'ok');

    const method = await fetch(baseUrl + '/', { method: 'POST' });
    assert.equal(method.status, 405);
    assert.equal(method.headers.get('allow'), 'GET, HEAD');

    const missing = await fetch(baseUrl + '/assets/missing.js');
    assert.equal(missing.status, 404);
  });
});
