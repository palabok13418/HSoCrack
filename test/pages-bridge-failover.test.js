import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../assets/web/pages-bridge.js', import.meta.url), 'utf8');
const primary = 'https://hsocrack.vercel.app';
const fallback = 'https://hsocrack.palabokmagtiis.workers.dev';

function createBridge(fetchImpl, hash = '', buildSha = '', configuredFallback = fallback) {
  const location = {
    href: 'https://palabok13418.github.io/HSoCrack/',
    hash,
    pathname: '/HSoCrack/',
    search: '',
  };
  const window = {
    fetch: fetchImpl,
    location,
    history: {
      replaceState(_state, _title, nextUrl) {
        location.hash = new URL(nextUrl, location.href).hash;
      },
    },
  };
  const sandbox = {
    window,
    document: { title: 'HSoCrack' },
    URL,
    URLSearchParams,
    Request,
    Headers,
    Response,
    AbortSignal,
    Promise,
  };
  const built = source
    .replaceAll('__HSO_API_ORIGIN__', primary)
    .replaceAll('__HSO_API_FALLBACK_ORIGINS__', configuredFallback)
    .replaceAll('__HSO_FRONTEND_COMMIT_SHA__', buildSha);
  vm.runInNewContext(built, sandbox, { filename: 'pages-bridge.js' });
  return window;
}

test('Pages bridge does not probe an unconfigured Worker fallback', async () => {
  const expectedSha = '5'.repeat(64);
  const calls = [];
  const window = createBridge(async (input) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    calls.push(url.origin + url.pathname);
    if (url.pathname === '/healthz') {
      return new Response(JSON.stringify({ ok: true, buildSha: expectedSha }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response('unauthenticated', { status: 401 });
  }, '', expectedSha, '');

  assert.equal(await window.HSO_API_VERSION_READY, true);
  assert.equal(window.HSO_API_ORIGINS.length, 1);
  assert.equal(window.HSO_API_ORIGINS[0], primary);
  const response = await window.fetch('/api/session');
  assert.equal(response.status, 401);
  assert.deepEqual(calls, [
    primary + '/healthz',
    primary + '/api/session',
  ]);
  assert.equal(window.HSO_API_ORIGIN, primary);
});

test('Pages bridge fails over from a failed Vercel GET and pins the working origin', async () => {
  const calls = [];
  const window = createBridge(async (input) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    calls.push(url.origin + url.pathname);
    if (url.origin === primary) {
      return new Response('function failed', {
        status: 500,
        headers: { 'x-vercel-error': 'FUNCTION_INVOCATION_FAILED' },
      });
    }
    return new Response('unauthenticated', { status: 401 });
  });

  const response = await window.fetch('/api/session');
  assert.equal(response.status, 401);
  assert.deepEqual(calls, [
    primary + '/api/session',
    fallback + '/api/session',
  ]);
  assert.equal(window.HSO_API_ORIGIN, fallback);
});

test('Pages bridge checks the backup session cookie when the primary reports no session', async () => {
  const calls = [];
  const window = createBridge(async (input) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    calls.push(url.origin);
    return url.origin === primary
      ? new Response('no primary cookie', { status: 401 })
      : new Response(JSON.stringify({ ok: true, user: { username: 'member' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
  });

  const response = await window.fetch('/api/session');
  assert.equal(response.status, 200);
  assert.deepEqual(calls, [primary, fallback]);
  assert.equal(window.HSO_API_ORIGIN, fallback);
});

test('Pages bridge does not replay a mutating request after an ambiguous Vercel 500', async () => {
  const calls = [];
  const window = createBridge(async (input, init = {}) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    calls.push({ origin: url.origin, method: init.method || 'GET' });
    return new Response('application error', { status: 500 });
  });

  const response = await window.fetch(primary + '/auth/logout', { method: 'POST' });
  assert.equal(response.status, 500);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].origin, primary);
});

test('Pages bridge retries a mutating request only when Vercel reports function initialization failure', async () => {
  const calls = [];
  const window = createBridge(async (input, init = {}) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    calls.push(url.origin);
    if (url.origin === primary) {
      return new Response('function initialization failed', {
        status: 500,
        headers: { 'x-vercel-error': 'FUNCTION_INVOCATION_FAILED' },
      });
    }
    return new Response(null, { status: 204 });
  });

  const response = await window.fetch(primary + '/auth/logout', { method: 'POST' });
  assert.equal(response.status, 204);
  assert.deepEqual(calls, [primary, fallback]);
  assert.equal(window.HSO_API_ORIGIN, fallback);
});

test('Pages bridge retries all-session logout after an explicit Vercel function initialization failure', async () => {
  const calls = [];
  const window = createBridge(async (input, init = {}) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    calls.push(url.origin + url.pathname);
    if (url.origin === primary) {
      return new Response('function initialization failed', {
        status: 500,
        headers: { 'x-vercel-error': 'FUNCTION_INVOCATION_FAILED' },
      });
    }
    return new Response(null, { status: 204 });
  });

  const response = await window.fetch(primary + '/auth/logout-all', { method: 'POST' });
  assert.equal(response.status, 204);
  assert.deepEqual(calls, [
    primary + '/auth/logout-all',
    fallback + '/auth/logout-all',
  ]);
  assert.equal(window.HSO_API_ORIGIN, fallback);
});

test('Pages bridge prefers an exact current-build backup over a healthy stale Vercel deployment', async () => {
  const expectedSha = '1'.repeat(64);
  const calls = [];
  const window = createBridge(async (input) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    calls.push(url.origin + url.pathname);
    const buildSha = url.origin === primary ? '2'.repeat(40) : expectedSha;
    if (url.pathname === '/healthz') {
      return new Response(JSON.stringify({ ok: true, buildSha }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ ok: true, user: { username: 'member' } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }, '', expectedSha);

  assert.equal(await window.HSO_API_VERSION_READY, true);
  assert.equal(window.HSO_API_ORIGIN, fallback);
  const response = await window.fetch('/api/session');
  assert.equal(response.status, 200);
  assert.deepEqual(calls.slice(0, 2), [primary + '/healthz', fallback + '/healthz']);
  assert.equal(calls[2], fallback + '/api/session');
});

test('Pages bridge keeps a healthy older backend available when no exact build is deployed', async () => {
  const expectedSha = '3'.repeat(64);
  const calls = [];
  const window = createBridge(async (input) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    calls.push(url.origin + url.pathname);
    if (url.pathname === '/healthz') {
      return new Response(JSON.stringify({
        ok: true,
        buildSha: '4'.repeat(64),
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }, '', expectedSha);

  assert.equal(await window.HSO_API_VERSION_READY, true);
  assert.equal(window.HSO_API_VERSION_MATCHED, false);
  assert.equal(window.HSO_API_ORIGIN, primary);
  const response = await window.fetch('/api/session');
  assert.equal(response.status, 200);
  assert.equal(calls[0], primary + '/healthz');
  assert.equal(calls[2], primary + '/api/session');
});

test('Pages bridge blocks API requests when no backend is reachable', async () => {
  const expectedSha = '3'.repeat(64);
  const window = createBridge(async () => {
    throw new TypeError('Network request failed');
  }, '', expectedSha);

  assert.equal(await window.HSO_API_VERSION_READY, false);
  await assert.rejects(window.fetch('/api/session'), /No HSoCrack backend matches/);
});

test('Pages bridge activates the OAuth handoff session on both backend origins', async () => {
  const token = 'a'.repeat(43);
  const calls = [];
  const window = createBridge(async (input, init = {}) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    calls.push({ origin: url.origin, path: url.pathname, method: init.method || 'GET' });
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }, '#hso_session=' + token);

  assert.equal(await window.HSO_API_SESSION_READY, true);
  assert.deepEqual(calls.map((call) => call.origin + call.path + ':' + call.method).sort(), [
    primary + '/api/session:GET',
    primary + '/auth/session/activate:POST',
    fallback + '/api/session:GET',
    fallback + '/auth/session/activate:POST',
  ].sort());
  assert.equal(window.HSO_API_ORIGIN, primary);
  assert.equal(window.location.hash, '');
});
