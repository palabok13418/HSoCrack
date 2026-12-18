import test from 'node:test';
import assert from 'node:assert/strict';
import { AddonClient } from '../src/services/addon-client.js';

test('uses BitChord-compatible User-Agent and JSON accept header', async () => {
  const addon = new AddonClient('https://example.test/manifest.json');
  const originalFetch = globalThis.fetch;
  let captured;
  globalThis.fetch = async (_url, options) => {
    captured = options;
    return new Response(JSON.stringify({ id: 'test.addon', resources: ['search', 'stream'] }), {
      status: 200, headers: { 'content-type': 'application/json' },
    });
  };
  try {
    await addon.manifest();
    assert.match(captured.headers['user-agent'], /^BitChord\/v/);
    assert.match(captured.headers['user-agent'], /HSoCrack Discord Bot/);
    assert.equal(captured.headers.accept, 'application/json');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('rejects manifest-declared BitChord attestation instead of pretending to authenticate', async () => {
  const addon = new AddonClient('https://example.test/manifest.json');
  addon.requestJson = async () => ({ id: 'locked.addon', bitchordAuth: true, resources: ['search', 'stream'] });
  await assert.rejects(addon.manifest(), /genuine BitChord Android device attestation/);
});

test('rejects a BitChord WWW-Authenticate challenge with a clear explanation', async () => {
  const addon = new AddonClient('https://example.test/manifest.json');
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ error: 'auth_required' }), {
    status: 401, headers: { 'www-authenticate': 'BitChord' },
  });
  try {
    await assert.rejects(addon.requestJson('https://example.test/manifest.json'), /hardware-backed proof/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('retries rate-limited addon requests using Retry-After', async () => {
  const addon = new AddonClient('https://example.test/manifest.json');
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    if (calls === 1) return new Response('busy', { status: 429, headers: { 'retry-after': '0.5' } });
    return new Response(JSON.stringify({ id: 'test.addon' }), { status: 200 });
  };
  try {
    assert.equal((await addon.requestJson('https://example.test/manifest.json')).id, 'test.addon');
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test('reports HTTP 403 as access denied even when the gateway returns HTML', async () => {
  const addon = new AddonClient('https://example.test/manifest.json');
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('<html><title>Forbidden</title></html>', {
    status: 403, headers: { 'content-type': 'text/html' },
  });
  try {
    await assert.rejects(addon.requestJson('https://example.test/manifest.json'), (error) => {
      assert.match(error.message, /access denied/i);
      assert.match(error.message, /403/);
      assert.doesNotMatch(error.message, /invalid JSON/i);
      return true;
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('reports a persistent fetch failure with host and connection context', async () => {
  const addon = new AddonClient('https://example.test/manifest.json');
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    const cause = Object.assign(new Error('temporary DNS failure'), { code: 'EAI_AGAIN' });
    throw new TypeError('fetch failed', { cause });
  };
  try {
    await assert.rejects(addon.requestJson('https://example.test/manifest.json'), (error) => {
      assert.match(error.message, /example\.test/);
      assert.match(error.message, /EAI_AGAIN/);
      return true;
    });
    assert.equal(calls, 3, 'should make the initial attempt plus two bounded retries');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('retries transient fetch failures and succeeds when the addon becomes reachable', async () => {
  const addon = new AddonClient('https://example.test/manifest.json');
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    if (calls === 1) throw new TypeError('fetch failed');
    return new Response(JSON.stringify({ id: 'recovered.addon' }), { status: 200 });
  };
  try {
    assert.equal((await addon.requestJson('https://example.test/manifest.json')).id, 'recovered.addon');
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
