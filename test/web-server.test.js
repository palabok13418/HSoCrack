import test from 'node:test';
import assert from 'node:assert/strict';
import { createWebServer } from '../src/web/server.js';

test('serves the web health endpoint', async (context) => {
  const server = createWebServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  context.after(() => new Promise((resolve) => server.close(resolve)));

  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const health = await fetch(baseUrl + '/healthz');
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { ok: true, service: 'hsocrack-web' });

  const page = await fetch(baseUrl + '/');
  assert.equal(page.status, 200);
  assert.match(await page.text(), /HSoCrack · Member Space/);

  const missing = await fetch(baseUrl + '/not-a-route');
  assert.equal(missing.status, 404);
});
