import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createVercelHandler } from '../src/web/vercel-handler.js';
import { createVercelApiHandler } from '../src/web/vercel-api-handler.js';
import { createSessionFunction } from '../api/session.js';
import singleSegmentRoute from '../api/[first].js';
import twoSegmentRoute from '../api/[first]/[second].js';
import threeSegmentRoute from '../api/[first]/[second]/[third].js';
import fourSegmentRoute from '../api/[first]/[second]/[third]/[fourth].js';

function responseDouble() {
  const response = new EventEmitter();
  response.headersSent = false;
  response.writableEnded = false;
  response.destroyed = false;
  response.statusCode = 200;
  response.headers = {};
  response.body = '';
  response.writeHead = (status, headers = {}) => {
    response.statusCode = status;
    response.headers = headers;
    response.headersSent = true;
    return response;
  };
  response.end = (body = '') => {
    response.body = String(body ?? '');
    response.writableEnded = true;
    response.emit('finish');
    return response;
  };
  return response;
}

test('Vercel handles GitHub Pages CORS preflights before starting the application', async () => {
  let storeCalls = 0;
  const handler = createVercelHandler({
    env: {
      WEB_FRONTEND_URL: 'https://palabok13418.github.io/HSoCrack/',
      WEB_FRONTEND_ORIGINS: 'https://palabok13418.github.io',
    },
    createStore: async () => {
      storeCalls += 1;
      return {};
    },
    createAppServer: () => { throw new Error('Preflight must not start the app.'); },
    logger: { error() {} },
  });
  const response = responseDouble();
  await handler({
    url: '/api/api/account/avatar',
    method: 'OPTIONS',
    headers: {
      origin: 'https://palabok13418.github.io',
      'access-control-request-method': 'GET',
      'access-control-request-headers': 'authorization,accept',
    },
  }, response);

  assert.equal(response.statusCode, 204);
  assert.equal(response.headers['Access-Control-Allow-Origin'], 'https://palabok13418.github.io');
  assert.equal(response.headers['Access-Control-Allow-Credentials'], 'true');
  assert.match(response.headers['Access-Control-Allow-Headers'], /Authorization/i);
  assert.equal(storeCalls, 0);
});

test('Vercel rejects CORS preflights from origins outside the frontend allowlist', async () => {
  const handler = createVercelHandler({
    env: {
      WEB_FRONTEND_URL: 'https://palabok13418.github.io/HSoCrack/',
      WEB_FRONTEND_ORIGINS: 'https://palabok13418.github.io',
    },
    createStore: async () => ({}),
    createAppServer: () => { throw new Error('Rejected preflight must not start the app.'); },
    logger: { error() {} },
  });
  const response = responseDouble();
  await handler({
    url: '/api/api/account/avatar',
    method: 'OPTIONS',
    headers: {
      origin: 'https://attacker.example',
      'access-control-request-method': 'GET',
      'access-control-request-headers': 'authorization',
    },
  }, response);

  assert.equal(response.statusCode, 403);
  assert.equal(response.headers['Access-Control-Allow-Origin'], undefined);
});

test('Vercel handler maps public rewrites back to the existing web-server paths', async () => {
  const seen = [];
  let storeCalls = 0;
  let serverCalls = 0;
  const fakeServer = {
    emit(event, request, response) {
      assert.equal(event, 'request');
      seen.push(request.url);
      response.writeHead(200, { 'Content-Type': 'text/plain' });
      response.end('ok');
      return true;
    },
  };
  const handler = createVercelHandler({
    env: { SUPABASE_URL: 'https://example.supabase.co' },
    createStore: async (env) => {
      storeCalls += 1;
      assert.equal(env.NODE_ENV, 'production');
      assert.equal(env.WEB_TRUST_PROXY, 'true');
      return {};
    },
    createAppServer: () => {
      serverCalls += 1;
      return fakeServer;
    },
    logger: { error() {} },
  });
  const rootResponse = responseDouble();
  await handler({ url: '/api/index', method: 'GET' }, rootResponse);
  const apiResponse = responseDouble();
  await handler({ url: '/api/api/activity/token?code=sample', method: 'POST' }, apiResponse);
  assert.equal(rootResponse.statusCode, 200);
  assert.equal(apiResponse.statusCode, 200);
  assert.deepEqual(seen, ['/', '/api/activity/token?code=sample']);
  assert.equal(storeCalls, 1);
  assert.equal(serverCalls, 1);
});


test('exact Vercel API functions preserve the application /api prefix', async () => {
  const seen = [];
  const fakeServer = {
    emit(_event, request, response) {
      seen.push(request.url);
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end('{"ok":true}');
      return true;
    },
  };
  const handler = createVercelApiHandler({
    createHandler: () => createVercelHandler({
      env: {},
      createStore: async () => ({}),
      createAppServer: () => fakeServer,
      logger: { error() {} },
    }),
  });
  for (const url of [
    '/api/dashboard/greeting?source=pages',
    '/api/dashboard/grades',
    '/api/jupiter/connection',
    '/api/jupiter/check',
    '/api/account/avatar',
    '/api/activity/token',
    '/api/activity/now-playing',
    '/api/activity/media/static?trackId=one',
    '/api/activity/media/motion?trackId=two',
  ]) {
    const response = responseDouble();
    await handler({ url, method: 'GET' }, response);
    assert.equal(response.statusCode, 200);
  }
  assert.deepEqual(seen, [
    '/api/dashboard/greeting?source=pages',
    '/api/dashboard/grades',
    '/api/jupiter/connection',
    '/api/jupiter/check',
    '/api/account/avatar',
    '/api/activity/token',
    '/api/activity/now-playing',
    '/api/activity/media/static?trackId=one',
    '/api/activity/media/motion?trackId=two',
  ]);
});

test('Vercel builds function entrypoints for one-, two-, three-, and four-segment routes', () => {
  assert.equal(typeof singleSegmentRoute, 'function');
  assert.equal(typeof twoSegmentRoute, 'function');
  assert.equal(typeof threeSegmentRoute, 'function');
  assert.equal(typeof fourSegmentRoute, 'function');
});

test('Vercel rewrites reach every nested application route without losing its prefix', async () => {
  const seen = [];
  const fakeServer = {
    emit(_event, request, response) {
      seen.push(request.url);
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end('{"ok":true}');
      return true;
    },
  };
  const handler = createVercelHandler({
    env: {},
    createStore: async () => ({}),
    createAppServer: () => fakeServer,
    logger: { error() {} },
  });

  const rewrittenRequests = [
    ['/api/api/dashboard/greeting?source=pages', '/api/dashboard/greeting?source=pages'],
    ['/api/api/dashboard/grades', '/api/dashboard/grades'],
    ['/api/api/jupiter/connection', '/api/jupiter/connection'],
    ['/api/api/account/avatar', '/api/account/avatar'],
    ['/api/auth/session/activate', '/auth/session/activate'],
    ['/api/assets/web/jupiter-icon', '/assets/web/jupiter-icon'],
    ['/api/api/activity/media/static?trackId=track-1', '/api/activity/media/static?trackId=track-1'],
    ['/api/api/activity/media/motion?trackId=track-1', '/api/activity/media/motion?trackId=track-1'],
  ];

  for (const [url] of rewrittenRequests) {
    const response = responseDouble();
    await handler({ url, method: 'GET' }, response);
    assert.equal(response.statusCode, 200);
  }
  assert.deepEqual(seen, rewrittenRequests.map(([, expected]) => expected));
});

test('exact /api/session function preserves the application API path', async () => {
  let seenUrl = '';
  const handler = createSessionFunction({
    createHandler: () => async (request, response) => {
      seenUrl = request.url;
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end('{"ok":true}');
    },
  });
  const response = responseDouble();
  await handler({ url: '/api/session?source=pages', method: 'GET' }, response);
  assert.equal(seenUrl, '/api/api/session?source=pages');
  assert.equal(response.statusCode, 200);
  assert.deepEqual(JSON.parse(response.body), { ok: true });
});

test('Vercel handler hides app initialization details from public responses', async () => {
  const logs = [];
  const handler = createVercelHandler({
    env: {},
    createStore: async () => ({}),
    createAppServer: () => { throw new Error('private application initialization detail'); },
    logger: { error: (...args) => logs.push(args) },
  });
  const response = responseDouble();
  await handler({ url: '/api/index', method: 'GET' }, response);
  assert.equal(response.statusCode, 503);
  assert.match(response.body, /could not load this page/i);
  assert.equal(response.body.includes('private application initialization detail'), false);
  assert.equal(JSON.stringify(logs).includes('private application initialization detail'), false);
});


test('Vercel keeps the public page available and disables OAuth when Supabase is unavailable', async () => {
  let capturedEnv = null;
  let capturedStore = null;
  const fakeServer = {
    emit(_event, _request, response) {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end('<main>HSoCrack</main>');
      return true;
    },
  };
  const handler = createVercelHandler({
    env: {
      DISCORD_OAUTH_CLIENT_SECRET: 'configured-but-storage-is-unavailable',
      DISCORD_TOKEN: 'configured-token',
      DISCORD_GUILD_ID: '12345678901234567',
    },
    createStore: async () => { throw new Error('SUPABASE_SECRET_KEY is missing'); },
    createAppServer: ({ env, store }) => {
      capturedEnv = env;
      capturedStore = store;
      return fakeServer;
    },
    logger: { error() {}, warn() {} },
  });
  const response = responseDouble();
  await handler({ url: '/api/index', method: 'GET' }, response);

  assert.equal(response.statusCode, 200);
  assert.match(response.body, /HSoCrack/);
  assert.equal(capturedEnv.DISCORD_OAUTH_CLIENT_SECRET, '');
  assert.equal(capturedEnv.DISCORD_TOKEN, '');
  assert.equal(capturedEnv.DISCORD_GUILD_ID, '');
  assert.equal(await capturedStore.getUserForSession('unavailable-session'), null);
  await assert.rejects(capturedStore.createSession('token', '12345678901234567', 1), /temporarily unavailable/);
});
