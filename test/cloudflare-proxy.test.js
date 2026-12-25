import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import cloudflareWorker from '../cloudflare/worker.js';
import { createWebServer, WebStore } from '../src/web/server.js';

const secret = 'test-cloudflare-proxy-secret-value-32-bytes';
const publicOrigin = 'https://hsocrack.palabokmagtiis.workers.dev';
const publicRedirectUri = publicOrigin + '/';
const backendOrigin = 'https://7df9da61.bots.kravn.org';

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve('http://127.0.0.1:' + server.address().port));
  });
}

test('Cloudflare Worker proxies same-origin mutations with authenticated edge headers', async (context) => {
  const originalFetch = globalThis.fetch;
  let capturedRequest;
  globalThis.fetch = async (request) => {
    capturedRequest = request;
    return new Response('proxied', { status: 200 });
  };
  context.after(() => { globalThis.fetch = originalFetch; });

  const request = new Request(publicOrigin + '/api/jupiter/check', {
    method: 'POST',
    headers: {
      Origin: publicOrigin,
      'Sec-Fetch-Site': 'same-origin',
      'CF-Connecting-IP': '203.0.113.42',
      'Content-Type': 'application/json',
    },
    body: '{"check":true}',
  });
  const response = await cloudflareWorker.fetch(request, {
    HSOCRACK_PROXY_SECRET: secret,
    BACKEND_ORIGIN: backendOrigin,
  });

  assert.equal(response.status, 200);
  assert.equal(capturedRequest.url, backendOrigin + '/api/jupiter/check');
  assert.equal(capturedRequest.redirect, 'manual');
  assert.equal(capturedRequest.headers.get('origin'), backendOrigin);
  assert.equal(capturedRequest.headers.get('x-hsocrack-proxy-secret'), secret);
  assert.equal(capturedRequest.headers.get('x-hsocrack-public-origin'), publicOrigin);
  assert.equal(capturedRequest.headers.get('x-hsocrack-client-ip'), '203.0.113.42');
  assert.equal(await capturedRequest.text(), '{"check":true}');
});

test('Cloudflare Worker rejects cross-origin mutations before contacting Kravn', async (context) => {
  const originalFetch = globalThis.fetch;
  let called = false;
  globalThis.fetch = async () => {
    called = true;
    return new Response('should not be called');
  };
  context.after(() => { globalThis.fetch = originalFetch; });

  const response = await cloudflareWorker.fetch(new Request(publicOrigin + '/auth/logout', {
    method: 'POST',
    headers: {
      Origin: 'https://attacker.example',
      'Sec-Fetch-Site': 'cross-site',
    },
    body: '',
  }), {
    HSOCRACK_PROXY_SECRET: secret,
    BACKEND_ORIGIN: backendOrigin,
  });

  assert.equal(response.status, 403);
  assert.equal(called, false);
});

test('Cloudflare Worker requires its shared proxy secret', async () => {
  const response = await cloudflareWorker.fetch(new Request(publicOrigin + '/healthz'), {
    BACKEND_ORIGIN: backendOrigin,
  });
  assert.equal(response.status, 503);
});

test('Kravn uses the authenticated Cloudflare origin for Discord OAuth PKCE', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-edge-oauth-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const server = createWebServer({
    env: {
      DISCORD_TOKEN: 'test-discord-token',
      DISCORD_GUILD_ID: '123456789012345678',
      DISCORD_OAUTH_CLIENT_SECRET: 'test-oauth-client-secret',
      WEB_DISCORD_REDIRECT_URI: 'https://7df9da61.bots.kravn.org',
      WEB_CLOUDFLARE_PROXY_SECRET: secret,
    },
    store,
    logger: { info() {}, warn() {}, error() {} },
  });
  const baseUrl = await listen(server);
  context.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const response = await fetch(baseUrl + '/auth/discord', {
    redirect: 'manual',
    headers: {
      'x-hsocrack-proxy-secret': secret,
      'x-hsocrack-public-origin': publicOrigin,
      'x-hsocrack-client-ip': '203.0.113.42',
      'x-forwarded-proto': 'https',
    },
  });
  assert.equal(response.status, 302);
  const authorization = new URL(response.headers.get('location'));
  assert.equal(authorization.origin, 'https://discord.com');
  assert.equal(authorization.searchParams.get('redirect_uri'), publicRedirectUri);
});


test('Cloudflare Worker pins scheme-relative request paths to the Kravn host', async (context) => {
  const originalFetch = globalThis.fetch;
  let capturedRequest;
  globalThis.fetch = async (request) => {
    capturedRequest = request;
    return new Response('ok', { status: 200 });
  };
  context.after(() => { globalThis.fetch = originalFetch; });

  const path = '//attacker.example/path';
  const response = await cloudflareWorker.fetch(new Request(publicOrigin + path), {
    HSOCRACK_PROXY_SECRET: secret,
    BACKEND_ORIGIN: backendOrigin,
  });

  assert.equal(response.status, 200);
  assert.equal(new URL(capturedRequest.url).origin, backendOrigin);
  assert.equal(new URL(capturedRequest.url).pathname, path);
});
