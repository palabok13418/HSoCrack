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
const backendOrigin = 'https://hsocrack.onrender.com';

test('Cloudflare uses asset-first routing for built dashboard files', () => {
  const config = fs.readFileSync(new URL('../cloudflare/wrangler.jsonc', import.meta.url), 'utf8');
  assert.match(config, /"directory": "\.\/public"/);
  assert.match(config, /"binding": "ASSETS"/);
  assert.doesNotMatch(config, /run_worker_first/);
});

test('Worker can return an asset binding response before backend proxy configuration', async () => {
  const response = await cloudflareWorker.fetch(
    new Request(publicOrigin + '/assets/web/greeting.js'),
    {
      ASSETS: {
        fetch: async () => new Response('export {};', {
          status: 200,
          headers: { 'Content-Type': 'text/javascript; charset=utf-8' },
        }),
      },
    },
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'text/javascript; charset=utf-8');
  assert.equal(await response.text(), 'export {};');
});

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

test('Cloudflare Worker rejects cross-origin mutations before contacting Render', async (context) => {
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

test('Cloudflare Worker requires an explicit Render origin and rejects unsafe origins', async () => {
  const missing = await cloudflareWorker.fetch(new Request(publicOrigin + '/healthz'), {
    HSOCRACK_PROXY_SECRET: secret,
  });
  assert.equal(missing.status, 503);

  for (const BACKEND_ORIGIN of [
    'http://hsocrack.onrender.com',
    'https://hsocrack.onrender.com/private-path',
    'https://user:password@hsocrack.onrender.com',
  ]) {
    const response = await cloudflareWorker.fetch(new Request(publicOrigin + '/healthz'), {
      HSOCRACK_PROXY_SECRET: secret,
      BACKEND_ORIGIN,
    });
    assert.equal(response.status, 503, BACKEND_ORIGIN);
  }
});

test('Cloudflare Worker requires its shared proxy secret', async () => {
  const response = await cloudflareWorker.fetch(new Request(publicOrigin + '/healthz'), {
    BACKEND_ORIGIN: backendOrigin,
  });
  assert.equal(response.status, 503);
});

test('Render uses the exact authenticated Cloudflare callback for OAuth authorization and token exchange', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-edge-oauth-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const userId = '23456789012345678';
  const env = {
    DISCORD_TOKEN: 'test-discord-token',
    DISCORD_GUILD_ID: '123456789012345678',
    DISCORD_OAUTH_CLIENT_SECRET: 'test-oauth-client-secret',
    WEB_DISCORD_REDIRECT_URI: 'https://hsocrack.onrender.com',
    WEB_CLOUDFLARE_PROXY_SECRET: secret,
    WEB_ALLOWED_DISCORD_USER_IDS: userId,
  };
  const fetchImpl = async (url, options = {}) => {
    const target = String(url);
    if (target.endsWith('/oauth2/token')) {
      const form = new URLSearchParams(options.body);
      assert.equal(form.get('redirect_uri'), publicRedirectUri);
      assert.equal(form.get('client_secret'), env.DISCORD_OAUTH_CLIENT_SECRET);
      return new Response(JSON.stringify({ access_token: 'oauth-user-token' }), { status: 200 });
    }
    if (target.endsWith('/users/@me')) {
      return new Response(JSON.stringify({
        id: userId,
        username: 'approved-member',
        global_name: 'Approved Member',
        bot: false,
      }), { status: 200 });
    }
    if (target.includes('/guilds/' + env.DISCORD_GUILD_ID + '/members/')) {
      return new Response(JSON.stringify({ pending: false, roles: [] }), { status: 200 });
    }
    throw new Error('Unexpected mocked Discord request: ' + target);
  };
  const server = createWebServer({
    env,
    store,
    fetchImpl,
    logger: { info() {}, warn() {}, error() {} },
  });
  const baseUrl = await listen(server);
  context.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const proxyHeaders = {
    'x-hsocrack-proxy-secret': secret,
    'x-hsocrack-public-origin': publicOrigin,
    'x-hsocrack-client-ip': '203.0.113.42',
    'x-forwarded-proto': 'https',
  };
  const response = await fetch(baseUrl + '/auth/discord', {
    redirect: 'manual',
    headers: proxyHeaders,
  });
  assert.equal(response.status, 302);
  const authorization = new URL(response.headers.get('location'));
  assert.equal(authorization.origin, 'https://discord.com');
  assert.equal(authorization.searchParams.get('client_id'), '1582977609359294616');
  assert.equal(authorization.searchParams.get('response_type'), 'code');
  assert.equal(authorization.searchParams.get('redirect_uri'), publicRedirectUri);
  assert.equal(authorization.searchParams.get('scope'), 'identify email');

  const cookies = response.headers.getSetCookie().map((value) => value.split(';', 1)[0]).join('; ');
  const state = authorization.searchParams.get('state');
  assert.ok(state);
  const callback = await fetch(baseUrl + '/?code=mock-code&state=' + encodeURIComponent(state), {
    redirect: 'manual',
    headers: { ...proxyHeaders, Cookie: cookies },
  });
  assert.equal(callback.status, 302);
  assert.equal(callback.headers.get('location'), '/');
  assert.ok(store.getUser(userId));

  const wrongOriginResponse = await fetch(baseUrl + '/auth/discord', {
    redirect: 'manual',
    headers: {
      ...proxyHeaders,
      'x-hsocrack-public-origin': 'https://attacker.example',
    },
  });
  assert.equal(wrongOriginResponse.status, 302);
  const wrongOriginAuthorization = new URL(wrongOriginResponse.headers.get('location'));
  assert.equal(wrongOriginAuthorization.searchParams.get('redirect_uri'), env.WEB_DISCORD_REDIRECT_URI);
});


test('Cloudflare Worker pins scheme-relative request paths to the configured Render host', async (context) => {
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
