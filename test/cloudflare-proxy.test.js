import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { createCloudflareApp } from '../cloudflare/runtime.js';
import { createCloudflareWebServer, createCloudflareWebStore, createWebServer, WebStore } from '../src/web/server.js';

const publicOrigin = 'https://hsocrack.palabokmagtiis.workers.dev';
const publicRedirectUri = publicOrigin;

function createTestWorker({ assetStatus = 200 } = {}) {
  const state = {
    serverCreations: 0,
    adapterCreations: 0,
    assetRequests: [],
    appRequests: [],
    appEnvironment: null,
  };
  const app = createCloudflareApp({
    publicRedirectUri,
    logger: { error() {} },
    createAppServer: async (env) => {
      state.serverCreations += 1;
      state.appEnvironment = env;
      return { marker: 'node-http-server' };
    },
    createHttpServerHandler: (server) => {
      assert.equal(server.marker, 'node-http-server');
      state.adapterCreations += 1;
      return {
        fetch: async (request, env, ctx) => {
          state.appRequests.push({ request, env, ctx });
          return new Response('served by Node app: ' + new URL(request.url).pathname);
        },
      };
    },
  });
  const env = {
    WEB_FRONTEND_ORIGINS: 'https://palabok13418.github.io',
    WEB_FRONTEND_URL: 'https://palabok13418.github.io/HSoCrack/',
    ASSETS: {
      fetch: async (request) => {
        state.assetRequests.push(request);
        return new Response('asset: ' + new URL(request.url).pathname, {
          status: assetStatus,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        });
      },
    },
  };
  return { app, env, state };
}

test('Wrangler explicitly resolves the post-quantum module from the Cloudflare project install', () => {
  const config = JSON.parse(fs.readFileSync(
    new URL('../cloudflare/wrangler.jsonc', import.meta.url),
    'utf8',
  ));
  assert.equal(
    config.alias?.['@noble/post-quantum/ml-kem.js'],
    './node_modules/@noble/post-quantum/ml-kem.js',
  );
  const packageJson = JSON.parse(fs.readFileSync(
    new URL('../cloudflare/package.json', import.meta.url),
    'utf8',
  ));
  assert.equal(packageJson.dependencies?.['@noble/post-quantum'], '0.8.1');
});


test('Wrangler tracks the Worker runtime variables without storing secrets in plaintext', () => {
  const config = JSON.parse(fs.readFileSync(
    new URL('../cloudflare/wrangler.jsonc', import.meta.url),
    'utf8',
  ));
  assert.equal(config.vars.WEB_DISCORD_REDIRECT_URI, publicRedirectUri);
  assert.equal(config.vars.WEB_FRONTEND_URL, 'https://palabok13418.github.io/HSoCrack/');
  assert.equal(config.vars.WEB_FRONTEND_ORIGINS, 'https://palabok13418.github.io');
  assert.equal(Object.hasOwn(config.vars, 'SUPABASE_URL'), false);
  assert.equal(config.durable_objects.bindings[0].name, 'WEB_STORE');
  assert.equal(config.durable_objects.bindings[0].class_name, 'HSoCrackWebStore');
  assert.deepEqual(config.migrations[0].new_sqlite_classes, ['HSoCrackWebStore']);
  assert.equal(
    config.vars.WEB_ALLOWED_DISCORD_USERNAMES,
    'palabok13418,santino09434,kenny95e,mood1030',
  );
  assert.equal(Object.hasOwn(config.vars, 'SUPABASE_SERVICE_ROLE_KEY'), false);
  assert.equal(Object.hasOwn(config.vars, 'DISCORD_TOKEN'), false);
});

test('Cloudflare serves staged website assets without a backend origin or proxy secret', async () => {
  const { app, env, state } = createTestWorker();
  const response = await app.fetch(new Request(publicOrigin + '/assets/web/greeting.js'), env);

  assert.equal(response.status, 200);
  assert.match(await response.text(), /assets\/web\/greeting\.js/);
  assert.equal(state.serverCreations, 0);
  assert.equal(state.assetRequests.length, 1);
});

test('Cloudflare serves the Activity HTML through the static asset binding', async () => {
  const { app, env, state } = createTestWorker();
  const response = await app.fetch(new Request(publicOrigin + '/activity'), env);

  assert.equal(response.status, 200);
  assert.equal(new URL(state.assetRequests[0].url).pathname, '/assets/activity/index.html');
  assert.match(response.headers.get('content-security-policy'), /frame-ancestors https:\/\/discord\.com/);
  assert.equal(response.headers.get('cross-origin-resource-policy'), 'cross-origin');
  assert.equal(response.headers.get('cache-control'), 'no-store');
});

test('Discord Activity launch parameters at the root render the Activity page', async () => {
  const { app, env, state } = createTestWorker();
  const response = await app.fetch(new Request(
    publicOrigin + '/?frame_id=frame&instance_id=instance&platform=desktop',
  ), env);

  assert.equal(response.status, 200);
  assert.equal(new URL(state.assetRequests[0].url).pathname, '/assets/activity/index.html');
});

test('Cloudflare routes dynamic paths to one lazily-created Node app instance', async () => {
  const { app, env, state } = createTestWorker();
  const first = await app.fetch(new Request(publicOrigin + '/healthz'), env);
  const second = await app.fetch(new Request(publicOrigin + '/auth/discord'), env);

  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal(state.serverCreations, 1);
  assert.equal(state.adapterCreations, 1);
  assert.equal(state.appRequests.length, 2);
  assert.equal(state.appEnvironment.NODE_ENV, 'production');
  assert.equal(state.appEnvironment.WEB_TRUST_PROXY, 'true');
  assert.equal(state.appEnvironment.WEB_DISCORD_REDIRECT_URI, publicRedirectUri);
  assert.equal(state.appEnvironment.BACKEND_ORIGIN, undefined);
});

test('Cloudflare applies origin-checked CORS to backup API and preflight responses', async () => {
  const { app, env } = createTestWorker();
  const origin = 'https://palabok13418.github.io';
  const response = await app.fetch(new Request(publicOrigin + '/healthz', {
    headers: { Origin: origin },
  }), env);
  assert.equal(response.headers.get('access-control-allow-origin'), origin);
  assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
  assert.equal(response.headers.get('cross-origin-resource-policy'), 'cross-origin');

  const preflight = await app.fetch(new Request(publicOrigin + '/api/security/passkeys/register/options', {
    method: 'OPTIONS',
    headers: {
      Origin: origin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type, authorization',
    },
  }), env);
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), origin);
  assert.match(preflight.headers.get('access-control-allow-methods') || '', /POST/);

  const denied = await app.fetch(new Request(publicOrigin + '/healthz', {
    headers: { Origin: 'https://example.com' },
  }), env);
  assert.equal(denied.headers.get('access-control-allow-origin'), null);
});

test('Cloudflare replaces visitor-supplied forwarding headers with the edge client IP', async () => {
  const { app, env, state } = createTestWorker();
  await app.fetch(new Request(publicOrigin + '/api/account/avatar', {
    headers: {
      'CF-Connecting-IP': '203.0.113.42',
      'X-Forwarded-For': '198.51.100.77',
      'X-Forwarded-Proto': 'http',
    },
  }), env);

  const forwarded = state.appRequests[0].request.headers;
  assert.equal(forwarded.get('x-forwarded-for'), '203.0.113.42');
  assert.equal(forwarded.get('x-forwarded-proto'), 'https');
  assert.equal(forwarded.get('x-forwarded-host'), 'hsocrack.palabokmagtiis.workers.dev');
});

test('Cloudflare logs a useful redacted initialization error without leaking secrets', async () => {
  const logs = [];
  const app = createCloudflareApp({
    logger: { error: (...args) => logs.push(args) },
    createAppServer: async () => {
      const error = new Error(
        'Durable Object request failed with Bearer eyJhbGciOiJIUzI1NiJ9.abcdefgh.ijklmnop',
      );
      error.code = 'CLOUDFLARE_WEB_STORE_REQUEST_FAILED';
      error.status = 401;
      throw error;
    },
    createHttpServerHandler: () => ({ fetch: async () => new Response('unexpected') }),
  });

  const response = await app.fetch(new Request(publicOrigin + '/healthz', {
    headers: { Origin: 'https://palabok13418.github.io' },
  }), { WEB_FRONTEND_ORIGINS: 'https://palabok13418.github.io' });
  assert.equal(response.status, 503);
  assert.equal(response.headers.get('access-control-allow-origin'), 'https://palabok13418.github.io');
  assert.equal(logs.length, 1);
  assert.match(logs[0][0], /initialization failed/);
  assert.equal(logs[0][1].code, 'CLOUDFLARE_WEB_STORE_REQUEST_FAILED');
  assert.equal(logs[0][1].status, 401);
  assert.match(logs[0][1].message, /Bearer \[REDACTED\]/);
  assert.doesNotMatch(logs[0][1].message, /eyJhbGci/);
});

test('Cloudflare rejects non-GET requests for staged static assets', async () => {
  const { app, env, state } = createTestWorker();
  const response = await app.fetch(new Request(publicOrigin + '/assets/web/greeting.js', {
    method: 'POST',
    body: 'not allowed',
  }), env);

  assert.equal(response.status, 405);
  assert.equal(state.assetRequests.length, 0);
});

test('Discord OAuth uses the direct Workers.dev callback without proxy headers', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-worker-oauth-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const userId = '23456789012345678';
  const env = {
    DISCORD_TOKEN: 'test-discord-token',
    DISCORD_GUILD_ID: '123456789012345678',
    DISCORD_OAUTH_CLIENT_SECRET: 'test-oauth-client-secret',
    WEB_DISCORD_REDIRECT_URI: publicRedirectUri,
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
    if (target.endsWith('/users/@me/connections')) {
      return new Response(JSON.stringify([{
        id: 'test-xbox-connection',
        name: 'Verified Test Gamertag',
        type: 'xbox',
        verified: true,
        revoked: false,
      }]), { status: 200 });
    }
    throw new Error('Unexpected mocked Discord request: ' + target);
  };
  const server = createWebServer({
    env,
    store,
    fetchImpl,
    jupiterBrowserAdapter: null,
    logger: { info() {}, warn() {}, error() {} },
  });
  const baseUrl = await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve('http://127.0.0.1:' + server.address().port));
  });
  context.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const response = await fetch(baseUrl + '/auth/discord', { redirect: 'manual' });
  assert.equal(response.status, 302);
  const authorization = new URL(response.headers.get('location'));
  assert.equal(authorization.searchParams.get('redirect_uri'), publicRedirectUri);
  assert.equal(authorization.searchParams.get('scope'), 'identify email connections');

  const cookies = response.headers.getSetCookie().map((value) => value.split(';', 1)[0]).join('; ');
  const state = authorization.searchParams.get('state');
  assert.ok(state);
  const callback = await fetch(baseUrl + '/?code=mock-code&state=' + encodeURIComponent(state), {
    redirect: 'manual',
    headers: { Cookie: cookies },
  });

  assert.equal(callback.status, 302);
  assert.equal(callback.headers.get('location'), '/');
  assert.ok(store.getUser(userId));
});



test('the production Cloudflare app can use its external Durable Object store without a local encryption key', () => {
  const store = {
    getUser() { return null; },
    saveUser() {},
    createSession() {},
    getUserForSession() { return null; },
    deleteSession() {},
    revokeSessions() {},
    isAccessBanned() { return false; },
    addAccessBan() {},
    getAccessBanCounts() { return { ips: 0, devices: 0 }; },
    removeExpiredSessions() {},
    destroy() {},
  };
  const server = createWebServer({
    env: { NODE_ENV: 'production' },
    store,
    logger: { info() {}, warn() {}, error() {} },
  });
  assert.ok(server);
  server.close();
});

test('the Cloudflare public failure response does not expose secret or binding setup details', async () => {
  const logs = [];
  const app = createCloudflareApp({
    logger: { error: (...args) => logs.push(args) },
    createAppServer: async () => ({ marker: 'node-http-server' }),
    createHttpServerHandler: () => ({
      fetch: async () => {
        const error = new Error('private diagnostic: missing WEB_STORE and WEB_POST_QUANTUM_ENCRYPTION_SEED');
        error.code = 'CLOUDFLARE_WEB_STORE_REQUEST_FAILED';
        throw error;
      },
    }),
  });
  const response = await app.fetch(new Request(publicOrigin + '/'), {});
  const body = await response.text();
  assert.equal(response.status, 503);
  assert.match(body, /Please try again/);
  assert.doesNotMatch(body, /WEB_STORE|WEB_POST_QUANTUM_ENCRYPTION_SEED|missing/);
  assert.equal(logs.length, 1);
  assert.equal(logs[0][1].code, 'CLOUDFLARE_WEB_STORE_REQUEST_FAILED');
});


test('public website startup and homepage remain available without Supabase, WEB_STORE, or the encryption seed', async (context) => {
  const logs = [];
  const server = await createCloudflareWebServer({
    env: { NODE_ENV: 'production' },
    logger: {
      info() {},
      warn: (...args) => logs.push(args),
      error() {},
    },
  });
  const baseUrl = await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve('http://127.0.0.1:' + server.address().port));
  });
  context.after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  const response = await fetch(baseUrl + '/');
  const markup = await response.text();
  assert.equal(response.status, 200);
  assert.match(markup, /<title>HSoCrack<\/title>/);
  assert.doesNotMatch(markup, /temporarily unavailable|WEB_STORE|SUPABASE/i);
  assert.ok(logs.some(([message]) => /Persistent account storage is unavailable during isAccessBanned/.test(message)));
});

test('Cloudflare account store degrades safe reads but fails account writes when its binding is absent', async () => {
  const logs = [];
  const store = createCloudflareWebStore(undefined, {
    logger: { warn: (...args) => logs.push(args) },
  });
  assert.equal(await store.getUser('23456789012345678'), null);
  assert.equal(await store.getUserForSession('session'), null);
  assert.equal(await store.isAccessBanned({ ipHash: 'hash' }), false);
  assert.deepEqual(await store.getAccessBanCounts(), { ips: 0, devices: 0 });
  assert.equal(await store.deleteSession('session'), undefined);
  assert.equal(await store.revokeSessions('23456789012345678'), 0);
  assert.equal(await store.addAccessBan({ ipHash: 'hash' }), false);
  await assert.rejects(
    store.saveUser({ discordId: '23456789012345678' }),
    /Persistent account storage is temporarily unavailable/,
  );
  await assert.rejects(
    store.createSession('session', '23456789012345678'),
    /Persistent account storage is temporarily unavailable/,
  );
  assert.ok(logs.length >= 9);
});

test('Cloudflare account store uses the named Durable Object RPC stub when configured', async () => {
  const calls = [];
  const stub = {
    getUser: async (id) => ({ discordId: id }),
    saveUser: async (user) => user,
    createSession: async () => true,
    getUserForSession: async () => null,
    deleteSession: async () => true,
    revokeSessions: async () => 2,
    isAccessBanned: async () => true,
    addAccessBan: async () => true,
    getAccessBanCounts: async () => ({ ips: 2, devices: 1 }),
    removeExpiredSessions: async () => true,
  };
  const store = createCloudflareWebStore({
    getByName(name) {
      calls.push(name);
      return stub;
    },
  }, { logger: { warn() {} } });
  assert.deepEqual(await store.getUser('23456789012345678'), { discordId: '23456789012345678' });
  assert.equal(await store.isAccessBanned({ ipHash: 'hash' }), true);
  assert.deepEqual(await store.getAccessBanCounts(), { ips: 2, devices: 1 });
  assert.ok(calls.every((name) => name === 'hsocrack-primary-web-store-v1'));
});
