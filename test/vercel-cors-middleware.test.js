import test from 'node:test';
import assert from 'node:assert/strict';
import { handleCorsRequest } from '../middleware.js';

const env = {
  WEB_FRONTEND_URL: 'https://palabok13418.github.io/HSoCrack/',
  WEB_FRONTEND_ORIGINS: 'https://palabok13418.github.io',
};
const frontendOrigin = 'https://palabok13418.github.io';

test('Vercel routing middleware answers Pages preflights before rewrites', () => {
  const request = new Request('https://hsocrack.vercel.app/auth/session/activate', {
    method: 'OPTIONS',
    headers: {
      Origin: frontendOrigin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'authorization,content-type',
    },
  });

  const response = handleCorsRequest(request, env, () => {
    throw new Error('An approved preflight must be answered before the API route.');
  });

  assert.equal(response.status, 204);
  assert.equal(response.headers.get('access-control-allow-origin'), frontendOrigin);
  assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
  assert.equal(response.headers.get('access-control-allow-methods'),
    'GET, HEAD, POST, PUT, DELETE, OPTIONS');
  assert.equal(response.headers.get('access-control-allow-headers'), 'authorization,content-type');
});

test('Vercel routing middleware answers preflights for avatar and dashboard API routes', () => {
  for (const path of [
    '/api/account/avatar',
    '/api/dashboard/greeting',
    '/api/dashboard/grades',
    '/api/jupiter/connection',
    '/HSoCrack/assets/web/jupiter-icon',
  ]) {
    const request = new Request('https://hsocrack.vercel.app' + path, {
      method: 'OPTIONS',
      headers: {
        Origin: frontendOrigin,
        'Access-Control-Request-Method': 'GET',
        'Access-Control-Request-Headers': 'authorization,accept',
      },
    });
    const response = handleCorsRequest(request, env, () => {
      throw new Error('A preflight must not continue into route resolution.');
    });
    assert.equal(response.status, 204, path);
    assert.equal(response.headers.get('access-control-allow-origin'), frontendOrigin, path);
  }
});

test('Vercel routing middleware refuses unapproved preflight origins', () => {
  const request = new Request('https://hsocrack.vercel.app/api/account/avatar', {
    method: 'OPTIONS',
    headers: {
      Origin: 'https://attacker.example',
      'Access-Control-Request-Method': 'GET',
      'Access-Control-Request-Headers': 'authorization',
    },
  });

  const response = handleCorsRequest(request, env, () => {
    throw new Error('An unapproved preflight must not continue.');
  });

  assert.equal(response.status, 403);
  assert.equal(response.headers.get('access-control-allow-origin'), null);
});

test('Vercel routing middleware passes normal requests through unchanged', () => {
  const expected = new Response('continued', { status: 200 });
  const request = new Request('https://hsocrack.vercel.app/api/session', {
    method: 'GET',
    headers: { Origin: frontendOrigin },
  });

  const response = handleCorsRequest(request, env, () => expected);
  assert.equal(response, expected);
});
