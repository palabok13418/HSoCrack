import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { createJupiterBrowserHttpServer } from '../jupiter-browser/server.js';
import { createRemoteJupiterBrowserAdapter } from '../src/web/jupiter-remote-adapter.js';

const SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const CREDENTIALS = {
  username: 'student',
  password: 'not-a-real-password',
  school: 'Sample High School',
  city: 'Stockton',
  state: 'us_ca',
};

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return 'http://127.0.0.1:' + server.address().port;
}

test('remote adapter authenticates server-to-server and returns only grade fields', async () => {
  const server = createJupiterBrowserHttpServer({
    env: { JUPITER_BROWSER_SERVICE_SECRET: SECRET },
    adapter: async ({ credentials, signal }) => {
      assert.equal(credentials.username, CREDENTIALS.username);
      assert.equal(credentials.school, CREDENTIALS.school);
      assert.equal(signal.aborted, false);
      return {
        status: 'success',
        grades: [
          { className: 'English 10', percentage: '95%', letter: 'A' },
          { className: 'Biology', percentage: '88%', letter: 'B+' },
        ],
        privateDebug: 'must-not-leave-browser-service',
      };
    },
    logger: { error() {} },
  });
  const endpoint = await listen(server);
  try {
    const adapter = createRemoteJupiterBrowserAdapter({
      endpoint,
      secret: SECRET,
      timeoutMs: 5_000,
    });
    const result = await adapter({ credentials: CREDENTIALS, signal: new AbortController().signal });
    assert.deepEqual(result, {
      status: 'success',
      grades: [
        { className: 'English 10', percentage: '95%', letter: 'A' },
        { className: 'Biology', percentage: '88%', letter: 'B+' },
      ],
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('browser service rejects unauthenticated and replayed requests', async () => {
  const server = createJupiterBrowserHttpServer({
    env: { JUPITER_BROWSER_SERVICE_SECRET: SECRET },
    adapter: async () => ({ status: 'success', grades: [] }),
    logger: { error() {} },
  });
  const endpoint = await listen(server);
  try {
    const unauthorized = await fetch(endpoint + '/v1/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credentials: CREDENTIALS }),
    });
    assert.equal(unauthorized.status, 401);

    let captured;
    const adapter = createRemoteJupiterBrowserAdapter({
      endpoint,
      secret: SECRET,
      timeoutMs: 5_000,
      fetchImpl: async (url, options) => {
        captured = options;
        return fetch(url, options);
      },
    });
    await adapter({ credentials: CREDENTIALS, signal: new AbortController().signal });
    const replay = await fetch(endpoint + '/v1/check', {
      method: captured.method,
      headers: captured.headers,
      body: captured.body,
    });
    assert.equal(replay.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('browser service rejects invalid signatures even when a request is fresh', async () => {
  const server = createJupiterBrowserHttpServer({
    env: { JUPITER_BROWSER_SERVICE_SECRET: SECRET },
    adapter: async () => ({ status: 'success', grades: [] }),
    logger: { error() {} },
  });
  const endpoint = await listen(server);
  try {
    const body = JSON.stringify({ credentials: CREDENTIALS });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const nonce = 'A'.repeat(32);
    const digest = createHash('sha256').update(body).digest('hex');
    const wrong = createHmac('sha256', 'x'.repeat(64))
      .update([timestamp, nonce, 'POST', '/v1/check', digest].join('\n'))
      .digest('hex');
    const response = await fetch(endpoint + '/v1/check', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'HSOCRACK-HMAC ' + timestamp + ':' + nonce + ':' + wrong,
      },
      body,
    });
    assert.equal(response.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('remote adapter refuses insecure non-local endpoints and missing secrets', () => {
  assert.equal(createRemoteJupiterBrowserAdapter({
    endpoint: 'http://browser.example.com',
    secret: SECRET,
  }), null);
  assert.equal(createRemoteJupiterBrowserAdapter({
    endpoint: 'https://browser.example.com',
    secret: 'short',
  }), null);
});
