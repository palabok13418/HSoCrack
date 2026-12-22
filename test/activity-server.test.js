import test from 'node:test';
import assert from 'node:assert/strict';
import { createActivityServer } from '../src/services/activity-server.js';

async function withServer(run) {
  const server = createActivityServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  try {
    const address = server.address();
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

test('serves the full-screen official BitChord web player at the Activities URL', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(baseUrl + '/');
    const html = await response.text();

    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') || '', /text\/html/);
    assert.match(response.headers.get('content-security-policy') || '', /frame-src https:\/\/bitchord-8bw\.pages\.dev/);
    assert.match(html, /src="https:\/\/bitchord-8bw\.pages\.dev\//);
    assert.match(html, /title="BitChord web player"/);
    assert.match(html, /allowfullscreen/);
  });
});

test('supports the Activities path and a lightweight health check', async () => {
  await withServer(async (baseUrl) => {
    const activity = await fetch(baseUrl + '/activities/');
    assert.equal(activity.status, 200);
    assert.match(await activity.text(), /BitChord web player/);

    const health = await fetch(baseUrl + '/healthz');
    assert.equal(health.status, 200);
    assert.equal(await health.text(), 'ok');
  });
});

test('rejects unsupported methods and unknown paths', async () => {
  await withServer(async (baseUrl) => {
    const method = await fetch(baseUrl + '/', { method: 'POST' });
    assert.equal(method.status, 405);
    assert.equal(method.headers.get('allow'), 'GET, HEAD');

    const missing = await fetch(baseUrl + '/not-a-route');
    assert.equal(missing.status, 404);
  });
});
