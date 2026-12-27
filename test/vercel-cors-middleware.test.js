import test from 'node:test';
import assert from 'node:assert/strict';
import { handleCorsRequest } from '../middleware.js';

const env = {
  WEB_FRONTEND_URL: 'https://palabok13418.github.io/HSoCrack/',
  WEB_FRONTEND_ORIGINS: 'https://palabok13418.github.io',
};
const frontendOrigin = 'https://palabok13418.github.io';

test('Vercel routing middleware answers Pages preflights before rewrites', async () => {
  const request = new Request('https://hsocrack.vercel.app/auth/session/activate', {
    method: 'OPTIONS',
    headers: {
      Origin: frontendOrigin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'authorization,content-type',
    },
  });
  const response = await handleCorsRequest(request, env, () => {
    throw new Error('An approved preflight must be answered before the API route.');
  });
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('access-control-allow-origin'), frontendOrigin);
  assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
  assert.equal(response.headers.get('access-control-allow-methods'), 'GET, HEAD, POST, PUT, DELETE, OPTIONS');
  assert.equal(response.headers.get('access-control-allow-headers'), 'authorization,content-type');
});

test('Vercel middleware attaches credentialed CORS headers to actual API responses through next()', async () => {
  let nextOptions;
  const request = new Request('https://hsocrack.vercel.app/api/session', {
    method: 'GET',
    headers: { Origin: frontendOrigin },
  });
  const response = await handleCorsRequest(request, env, async (options) => {
    nextOptions = options;
    return new Response('{"ok":true}', {
      status: 200,
      headers: {
        ...options.headers,
        'Content-Type': 'application/json',
        'Set-Cookie': 'hso_session=test; HttpOnly; Secure',
        'Cache-Control': 'no-store',
      },
    });
  });
  assert.deepEqual(nextOptions.headers, {
    'Access-Control-Allow-Origin': frontendOrigin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Expose-Headers': 'Content-Type, Content-Length, Cache-Control',
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'Vary': 'Origin',
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('access-control-allow-origin'), frontendOrigin);
  assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
  assert.equal(response.headers.get('content-type'), 'application/json');
  assert.equal(response.headers.get('set-cookie'), 'hso_session=test; HttpOnly; Secure');
  assert.equal(await response.text(), '{"ok":true}');
});

test('Vercel middleware preserves multiple Set-Cookie values on actual responses', async () => {
  const cookies = ['one=1; Path=/; HttpOnly', 'two=2; Path=/; Secure'];
  let nextOptions;
  const response = await handleCorsRequest(new Request('https://hsocrack.vercel.app/auth/discord/callback', {
    method: 'GET', headers: { Origin: frontendOrigin },
  }), env, async (options) => {
    nextOptions = options;
    const headers = new Headers(options.headers);
    for (const cookie of cookies) headers.append('Set-Cookie', cookie);
    return new Response(null, { status: 302, headers });
  });
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('access-control-allow-origin'), frontendOrigin);
  if (typeof response.headers.getSetCookie === 'function') {
    assert.deepEqual(response.headers.getSetCookie(), cookies);
  }
  assert.ok(nextOptions.headers);
});

test('Vercel routing middleware answers preflights for avatar and dashboard API routes', async () => {
  for (const path of [
    '/api/account/avatar',
    '/api/dashboard/greeting',
    '/api/dashboard/grades',
    '/api/jupiter/connection',
    '/HSoCrack/assets/web/jupiter-icon',
    '/auth/session/activate',
    '/assets/web/jupiter-icon',
  ]) {
    const request = new Request('https://hsocrack.vercel.app' + path, {
      method: 'OPTIONS',
      headers: {
        Origin: frontendOrigin,
        'Access-Control-Request-Method': 'GET',
        'Access-Control-Request-Headers': 'authorization,accept',
      },
    });
    const response = await handleCorsRequest(request, env, () => {
      throw new Error('A preflight must not continue into route resolution.');
    });
    assert.equal(response.status, 204, path);
    assert.equal(response.headers.get('access-control-allow-origin'), frontendOrigin, path);
  }
});

test('Vercel routing middleware refuses unapproved preflight origins', async () => {
  const request = new Request('https://hsocrack.vercel.app/api/account/avatar', {
    method: 'OPTIONS',
    headers: {
      Origin: 'https://attacker.example',
      'Access-Control-Request-Method': 'GET',
      'Access-Control-Request-Headers': 'authorization',
    },
  });
  const response = await handleCorsRequest(request, env, () => {
    throw new Error('An unapproved preflight must not continue.');
  });
  assert.equal(response.status, 403);
  assert.equal(response.headers.get('access-control-allow-origin'), null);
});

test('Vercel routing middleware passes normal requests through unchanged without an Origin', async () => {
  const expected = new Response('continued', { status: 200 });
  const request = new Request('https://hsocrack.vercel.app/api/session', { method: 'GET' });
  const response = await handleCorsRequest(request, env, () => expected);
  assert.equal(response, expected);
});
