import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createWebServer, WebStore } from '../src/web/server.js';

function cookieHeader(response) {
  return String(response.headers.get('set-cookie') || '')
    .split(/,\s*(?=__Host-hso_)/)
    .map((part) => part.split(';', 1)[0])
    .filter(Boolean)
    .join('; ');
}

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return 'http://127.0.0.1:' + server.address().port;
}

function requestWithHost(baseUrl, requestPath, host, headers = {}) {
  const target = new URL(baseUrl);
  return new Promise((resolve, reject) => {
    const request = http.request({
      hostname: target.hostname,
      port: target.port,
      path: requestPath,
      method: 'GET',
      headers: { Host: host, ...headers },
    }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => resolve({
        status: response.statusCode,
        headers: response.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      }));
    });
    request.once('error', reject);
    request.end();
  });
}

test('refuses production startup without post-quantum account-store encryption', () => {
  assert.throws(
    () => createWebServer({ env: { NODE_ENV: 'production' } }),
    /WEB_POST_QUANTUM_ENCRYPTION_SEED is required in production/,
  );
});

test('serves the web health endpoint and member space page', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const server = createWebServer({
    store,
    env: {
      DISCORD_OAUTH_CLIENT_SECRET: 'test-oauth-secret',
      DISCORD_GUILD_ID: '12345678901234567',
      DISCORD_TOKEN: 'test-bot-token',
      HSO_BACKEND_BUILD_SHA: 'a'.repeat(40),
    },
  });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const health = await fetch(baseUrl + '/healthz');
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), {
    ok: true,
    service: 'hsocrack-web',
    buildSha: 'a'.repeat(40),
  });

  const page = await fetch(baseUrl + '/');
  assert.equal(page.status, 200);
  const markup = await page.text();
  assert.match(markup, /<title>HSoCrack<\/title>/);
  assert.match(markup, /class="button discord-button"/);
  assert.match(markup, /href="\/auth\/discord"/);
  assert.match(markup, /Login with Discord/);
  const removedMinecraftRoute = await fetch(baseUrl + '/minecraft/connect');
  assert.equal(removedMinecraftRoute.status, 404);
  assert.ok(markup.includes('<link rel="icon" href="/favicon.svg?v=hso-app-icon">'));
  assert.match(markup, /background-image:url\("\/assets\/web\/d8680b1c1576ecc8\.svg"\)/);
  assert.match(markup, /place-items:center/);
  assert.match(markup, /height:100dvh/);
  assert.match(markup, /overflow:hidden/);
  assert.match(markup, /\.button\.discord-button\{(?:position:relative;isolation:isolate;)?display:inline-flex;align-items:center;justify-content:center;gap:12px;width:min\(264px,calc\(100vw - 40px\)\);min-height:54px/);
  assert.match(markup, /\.discord-icon\{display:block;width:24px;height:auto;flex:0 0 24px;object-fit:contain\}/);
  assert.match(markup, /\.button\.discord-button:focus-visible\{outline:3px solid rgba\(255,255,255,\.92\);outline-offset:4px\}/);
  assert.match(markup, /\.button\.discord-button::before\{position:absolute;z-index:-1;inset:-7px;border-radius:inherit;background:#5865f2;filter:blur\(13px\);opacity:0;transform:scale\(\.92\);transition:opacity \.36s cubic-bezier\(\.2,\.7,\.2,1\),transform \.36s cubic-bezier\(\.2,\.7,\.2,1\);pointer-events:none;content:""\}/);
  assert.match(markup, /\.button\.discord-button:hover::before,\.button\.discord-button:focus-visible::before\{opacity:\.82;transform:scale\(1\)\}/);
  assert.match(markup, /@media\(prefers-reduced-motion:reduce\)\{\.button\.discord-button,\.button\.discord-button::before\{transition:none\}\}/);
  assert.match(markup, /\.button\.discord-button:hover\{background:#5865f2;box-shadow:0 0 0 1px rgba\(88,101,242,\.34\),0 0 16px rgba\(88,101,242,\.62\),0 0 34px rgba\(88,101,242,\.38\),inset 0 1px 0 rgba\(255,255,255,\.13\);transform:translateY\(-1px\)\}/);
  assert.doesNotMatch(markup, /\.button\.discord-button:hover\{background:#4752c4/);
  assert.match(markup, /transition:opacity \.36s cubic-bezier\(\.2,\.7,\.2,1\),transform \.36s cubic-bezier\(\.2,\.7,\.2,1\)/);
  assert.ok(markup.includes('src="/assets/web/5abc27131b4da101245e010771dff1cdbefd7f38.svg"'));
  assert.ok(markup.includes('@font-face{font-family:"ABC Ginto Discord Nord";src:url("/assets/web/67110b10efb84547ce5e8ef7_ABCGintoDiscordNord-Bold.woff2") format("woff2");font-style:normal;font-weight:700;font-display:swap}'));
  assert.match(markup, /font-family:"ABC Ginto Discord Nord","gg sans","Noto Sans","Helvetica Neue",Arial,sans-serif;font-size:15px;font-weight:700/);
  assert.match(markup, /\.button\.discord-button span\{white-space:nowrap\}/);
  assert.match(markup, /\.button\.discord-button\{[^}]*font-weight:700/);
  assert.doesNotMatch(markup, /<svg class="discord-icon"/);
  assert.doesNotMatch(markup, /position:absolute;left:17px;top:50%/);
  assert.doesNotMatch(markup, /radial-gradient|Your people|Private messaging|Member Space|web service online/i);
  assert.match(page.headers.get('content-security-policy'), /img-src 'self'/);
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
  assert.match(page.headers.get('x-robots-tag'), /noindex/);
  assert.equal(page.headers.get('x-download-options'), 'noopen');
  assert.equal(page.headers.get('x-permitted-cross-domain-policies'), 'none');
  assert.equal(page.headers.get('x-dns-prefetch-control'), 'off');
  assert.equal(page.headers.get('cross-origin-opener-policy'), 'same-origin-allow-popups');
  assert.equal(page.headers.get('cross-origin-resource-policy'), 'same-origin');
  assert.match(page.headers.get('content-security-policy'), /object-src 'none'/);

  const missing = await fetch(baseUrl + '/not-a-route');
  assert.equal(missing.status, 404);
});


test('allows credentialed Pages API requests only from the configured frontend origin', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-pages-cors-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const server = createWebServer({
    store,
    env: {
      WEB_FRONTEND_ORIGINS: 'https://palabok13418.github.io',
    },
  });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const allowedOrigin = 'https://palabok13418.github.io';
  const preflight = await fetch(baseUrl + '/api/session', {
    method: 'OPTIONS',
    headers: {
      Origin: allowedOrigin,
      'Access-Control-Request-Method': 'GET',
      'Access-Control-Request-Headers': 'accept,authorization',
    },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), allowedOrigin);
  assert.equal(preflight.headers.get('access-control-allow-credentials'), 'true');
  assert.match(preflight.headers.get('access-control-allow-headers'), /authorization/i);
  assert.equal(preflight.headers.get('cross-origin-resource-policy'), 'cross-origin');

  const session = await fetch(baseUrl + '/api/session', {
    headers: { Origin: allowedOrigin, Accept: 'application/json' },
  });
  assert.equal(session.status, 401);
  assert.equal(session.headers.get('access-control-allow-origin'), allowedOrigin);
  assert.deepEqual(await session.json(), { ok: false, error: 'UNAUTHORIZED' });

  const untrustedPreflight = await fetch(baseUrl + '/api/session', {
    method: 'OPTIONS',
    headers: {
      Origin: 'https://example.invalid',
      'Access-Control-Request-Method': 'GET',
    },
  });
  assert.equal(untrustedPreflight.status, 403);
  assert.equal(untrustedPreflight.headers.get('access-control-allow-origin'), null);
});


test('serves the original HSoCrack Discord application icon bytes as the site favicon', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-favicon-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const iconBytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]);
  const fetchImpl = async (url, options = {}) => {
    const target = String(url);
    if (target === 'https://discord.com/api/v10/applications/@me') {
      assert.equal(options.headers.Authorization, 'Bot private-test-token');
      return new Response(JSON.stringify({ id: '1582977609359294616', icon: 'hso-app-icon-hash' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (target === 'https://cdn.discordapp.com/app-icons/1582977609359294616/hso-app-icon-hash.png?size=128') {
      return new Response(iconBytes, { status: 200, headers: { 'Content-Type': 'image/png' } });
    }
    throw new Error('Unexpected favicon request: ' + target);
  };
  const server = createWebServer({ env: { DISCORD_TOKEN: 'private-test-token' }, store, fetchImpl, logger: { warn() {} } });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const response = await fetch(baseUrl + '/favicon.svg');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'image/svg+xml; charset=utf-8');
  assert.equal(response.headers.get('cross-origin-resource-policy'), 'cross-origin');
  const favicon = await response.text();
  assert.match(favicon, /<svg[^>]+viewBox="0 0 128 128"/);
  assert.match(favicon, /<rect x="2" y="2" width="124" height="124" rx="28"/);
  assert.match(favicon, /<rect width="128" height="128" rx="30"/);
  assert.ok(favicon.includes('data:image/png;base64,' + iconBytes.toString('base64')));
  assert.equal(response.headers.get('cache-control'), 'public, max-age=300, stale-while-revalidate=60');

  const head = await fetch(baseUrl + '/favicon.svg', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-type'), 'image/svg+xml; charset=utf-8');
  assert.ok(Number(head.headers.get('content-length')) > iconBytes.length);
});

test('does not invent a favicon when the Discord application has no icon', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-favicon-fallback-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const server = createWebServer({ env: {}, store, logger: { warn() {} } });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const response = await fetch(baseUrl + '/favicon.svg');
  assert.equal(response.status, 503);
  assert.equal(response.headers.get('content-type'), 'text/plain; charset=utf-8');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(await response.text(), 'Discord application icon unavailable');
});

test('serves the repository SVG login background as an image', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-background-'));
  const imagePath = path.join(directory, 'd8680b1c1576ecc8.svg');
  const imageBytes = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2"><rect width="2" height="2" fill="#5865f2"/></svg>');
  fs.writeFileSync(imagePath, imageBytes);
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const server = createWebServer({ env: { WEB_LOGIN_BACKGROUND_FILE: imagePath }, store });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const response = await fetch(baseUrl + '/assets/web/d8680b1c1576ecc8.svg');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'image/svg+xml; charset=utf-8');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), imageBytes);

  const head = await fetch(baseUrl + '/assets/web/d8680b1c1576ecc8.svg', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-length'), String(imageBytes.length));
});

test('serves the Discord sign-in logo from its repository SVG asset', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-discord-logo-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const server = createWebServer({ store, env: {} });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const expected = fs.readFileSync(path.join(process.cwd(), 'assets/web/5abc27131b4da101245e010771dff1cdbefd7f38.svg'));
  const response = await fetch(baseUrl + '/assets/web/5abc27131b4da101245e010771dff1cdbefd7f38.svg');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'image/svg+xml; charset=utf-8');
  assert.equal(response.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), expected);

  const head = await fetch(baseUrl + '/assets/web/5abc27131b4da101245e010771dff1cdbefd7f38.svg', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-length'), String(expected.length));
});

test('serves the Discord login font as a WOFF2 asset', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-discord-font-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const server = createWebServer({ store, env: {} });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const expected = fs.readFileSync(path.join(process.cwd(), 'assets/web/67110b10efb84547ce5e8ef7_ABCGintoDiscordNord-Bold.woff2'));
  const response = await fetch(baseUrl + '/assets/web/67110b10efb84547ce5e8ef7_ABCGintoDiscordNord-Bold.woff2');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'font/woff2');
  assert.equal(response.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), expected);

  const head = await fetch(baseUrl + '/assets/web/67110b10efb84547ce5e8ef7_ABCGintoDiscordNord-Bold.woff2', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-length'), String(expected.length));
});

test('keeps Discord sign-in disabled until private credentials and an allowlist exist', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-auth-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const server = createWebServer({ env: {}, store });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const home = await fetch(baseUrl + '/');
  assert.equal(home.status, 200);
  const homeMarkup = await home.text();
  assert.match(homeMarkup, /Discord sign-in is not configured yet/);
  assert.equal(homeMarkup.includes('href="/auth/discord"'), false);

  const response = await fetch(baseUrl + '/auth/discord');
  assert.equal(response.status, 503);
  const responseMarkup = await response.text();
  assert.match(responseMarkup, /Discord sign-in needs private OAuth and allowlist settings/);
  assert.equal(responseMarkup.includes('href="/auth/discord"'), false);
});


test("uses the Vercel URL as the default Discord OAuth callback despite a legacy Render URL", async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-default-redirect-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const env = {
    DISCORD_CLIENT_ID: 'stale-client-id',
    DISCORD_OAUTH_CLIENT_SECRET: 'oauth-client-secret',
    RENDER_EXTERNAL_URL: 'https://hsocrack.onrender.com',
    DISCORD_GUILD_ID: '12345678901234567',
    DISCORD_TOKEN: 'private-bot-token',
    WEB_ALLOWED_DISCORD_USERNAMES: 'approved',
  };
  const server = createWebServer({ env, store });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const home = await fetch(baseUrl + '/');
  const pageMarkup = await home.text();
  assert.match(pageMarkup, /id="hso-open-login" class="hso-open-login-link"/);
  assert.match(pageMarkup, /id="hso-login-overlay" class="hso-login-overlay" hidden/);
  assert.match(pageMarkup, /role="dialog" aria-modal="true" aria-labelledby="hso-login-title"/);
  assert.match(pageMarkup, /class="button discord-button"/);
  assert.match(pageMarkup, /Login with Discord/);
  assert.match(pageMarkup, /class="button discord-button" href="\/auth\/discord">[\s\S]*?<\/a><button id="hso-open-login" class="hso-open-login-link" type="button">Log in<\/button><div id="hso-login-overlay"/);
  assert.doesNotMatch(pageMarkup.slice(pageMarkup.indexOf('id="hso-login-overlay"')), /class="button discord-button"/);
  assert.ok(pageMarkup.includes('<img class="discord-icon" src="/assets/web/5abc27131b4da101245e010771dff1cdbefd7f38.svg"'));
  assert.match(pageMarkup, /#5865f2/);
  assert.match(pageMarkup, /<button class="button hso-password-login" type="submit">Sign In<\/button>/);
  assert.doesNotMatch(pageMarkup, /Sign in with password/);
  assert.match(pageMarkup, /hso-passkey-icon" aria-hidden="true">passkey<\/span><span>Sign in with passkey/);
  assert.match(pageMarkup, /fonts\.googleapis\.com\/css2\?family=Material\+Symbols\+Outlined/);
  assert.match(pageMarkup, /\.hso-login-dialog\{[^}]*border:1px solid/);
  assert.match(pageMarkup, /\.hso-login-form\{[^}]*border:0/);
  assert.match(pageMarkup, /\.hso-login-form input\{[^}]*border:0/);
  assert.match(pageMarkup, /\.hso-login-form button\{[^}]*border:0/);
  assert.match(pageMarkup, /\.hso-login-close\{[^}]*border:0/);
  assert.match(pageMarkup, /font-family:"Material Symbols Outlined"/);

  const response = await fetch(baseUrl + '/auth/discord', { redirect: 'manual' });
  assert.equal(response.status, 302);
  const authorization = new URL(response.headers.get('location'));
  assert.equal(authorization.origin, 'https://discord.com');
  assert.equal(authorization.pathname, '/oauth2/authorize');
  assert.equal(authorization.searchParams.get('client_id'), '1582977609359294616');
  assert.equal(authorization.searchParams.get('response_type'), 'code');
  assert.equal(
    authorization.searchParams.get('redirect_uri'),
    'https://hsocrack.vercel.app',
  );
  assert.equal(authorization.searchParams.get('scope'), 'identify email connections');
});

test('pins Deplexo-hosted OAuth to the Deplexo callback even when a stale Kravn URL is configured', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-deplexo-oauth-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const expectedRedirect = 'https://hsocrack.de.deplexo.com';
  const env = {
    DISCORD_OAUTH_CLIENT_SECRET: 'oauth-client-secret',
    WEB_DISCORD_REDIRECT_URI: 'https://7df9da61.bots.kravn.org',
    DISCORD_GUILD_ID: '12345678901234567',
    DISCORD_TOKEN: 'private-bot-token',
    WEB_ALLOWED_DISCORD_USERNAMES: 'approved',
    WEB_APP_DATA_FILE: path.join(directory, 'webapp.json'),
  };
  let exchangedRedirect = '';
  const fetchImpl = async (url, options = {}) => {
    const target = String(url);
    if (target.endsWith('/oauth2/token')) {
      const form = new URLSearchParams(options.body);
      exchangedRedirect = form.get('redirect_uri');
      assert.equal(exchangedRedirect, expectedRedirect);
      assert.equal(form.get('client_secret'), 'oauth-client-secret');
      assert.ok(form.get('code_verifier'));
      return new Response(JSON.stringify({ access_token: 'oauth-user-token' }), { status: 200 });
    }
    if (target.endsWith('/users/@me')) {
      return new Response(JSON.stringify({
        id: '23456789012345678',
        username: 'approved',
        global_name: 'Approved Member',
        email: 'approved@example.test',
        verified: true,
      }), { status: 200 });
    }
    if (target.includes('/guilds/' + env.DISCORD_GUILD_ID + '/members/')) {
      return new Response(JSON.stringify({ pending: false }), { status: 200 });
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
    logger: { info() {}, warn() {}, error() {} },
  });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const start = await requestWithHost(baseUrl, '/auth/discord', 'hsocrack.de.deplexo.com');
  assert.equal(start.status, 302);
  const authorization = new URL(start.headers.location);
  assert.equal(authorization.searchParams.get('client_id'), '1582977609359294616');
  assert.equal(authorization.searchParams.get('response_type'), 'code');
  assert.equal(authorization.searchParams.get('redirect_uri'), expectedRedirect);
  assert.equal(authorization.searchParams.get('scope'), 'identify email connections');
  assert.equal(authorization.searchParams.get('code_challenge_method'), 'S256');

  const state = authorization.searchParams.get('state');
  assert.ok(state);
  const cookies = (start.headers['set-cookie'] || [])
    .map((value) => value.split(';', 1)[0])
    .join('; ');
  assert.match(cookies, /__Host-hso_oauth_state=/);
  assert.match(cookies, /__Host-hso_oauth_verifier=/);

  const callback = await requestWithHost(
    baseUrl,
    '/?code=mock-code&state=' + encodeURIComponent(state),
    'hsocrack.de.deplexo.com',
    { Cookie: cookies },
  );
  assert.equal(callback.status, 302);
  assert.equal(callback.headers.location, '/');
  assert.equal(exchangedRedirect, expectedRedirect);
  assert.ok(store.getUser('23456789012345678'));
});

test('links an approved Discord account with one-time state and PKCE', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-oauth-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const env = {
    DISCORD_CLIENT_ID: '1582977609359294616',
    DISCORD_OAUTH_CLIENT_SECRET: 'oauth-client-secret',
    WEB_DISCORD_REDIRECT_URI: 'https://hsocrack.onrender.com',
    DISCORD_GUILD_ID: '12345678901234567',
    DISCORD_TOKEN: 'private-bot-token',
    WEB_ALLOWED_DISCORD_USERNAMES: 'approved',
    WEB_APPROVED_GREETING_NAMES: '{"approved":"Alex"}',
    WEB_APP_DATA_FILE: path.join(directory, 'webapp.json'),
  };
  let receivedVerifier = '';
  const fetchImpl = async (url, options = {}) => {
    const target = String(url);
    if (target.endsWith('/oauth2/token')) {
      const form = new URLSearchParams(options.body);
      receivedVerifier = form.get('code_verifier');
      assert.equal(form.get('client_secret'), 'oauth-client-secret');
      assert.equal(form.get('redirect_uri'), env.WEB_DISCORD_REDIRECT_URI);
      return new Response(JSON.stringify({ access_token: 'oauth-user-token' }), { status: 200 });
    }
    if (target.endsWith('/users/@me')) {
      assert.equal(options.headers.Authorization, 'Bearer oauth-user-token');
      return new Response(JSON.stringify({
        id: '23456789012345678',
        username: 'approved',
        global_name: 'Approved Member',
        email: 'approved@example.test',
        verified: true,
        avatar: 'avatar-hash',
      }), { status: 200 });
    }
    if (target.includes('/guilds/' + env.DISCORD_GUILD_ID + '/members/')) {
      assert.equal(options.headers.Authorization, 'Bot private-bot-token');
      return new Response(JSON.stringify({
        pending: false,
        user: {
          id: '23456789012345678',
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createWebServer, WebStore } from '../src/web/server.js';

function cookieHeader(response) {
  return String(response.headers.get('set-cookie') || '')
    .split(/,\s*(?=__Host-hso_)/)
    .map((part) => part.split(';', 1)[0])
    .filter(Boolean)
    .join('; ');
}

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return 'http://127.0.0.1:' + server.address().port;
}

function requestWithHost(baseUrl, requestPath, host, headers = {}) {
  const target = new URL(baseUrl);
  return new Promise((resolve, reject) => {
    const request = http.request({
      hostname: target.hostname,
      port: target.port,
      path: requestPath,
      method: 'GET',
      headers: { Host: host, ...headers },
    }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => resolve({
        status: response.statusCode,
        headers: response.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      }));
    });
    request.once('error', reject);
    request.end();
  });
}

test('refuses production startup without post-quantum account-store encryption', () => {
  assert.throws(
    () => createWebServer({ env: { NODE_ENV: 'production' } }),
    /WEB_POST_QUANTUM_ENCRYPTION_SEED is required in production/,
  );
});

test('serves the web health endpoint and member space page', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const server = createWebServer({
    store,
    env: {
      DISCORD_OAUTH_CLIENT_SECRET: 'test-oauth-secret',
      DISCORD_GUILD_ID: '12345678901234567',
      DISCORD_TOKEN: 'test-bot-token',
      HSO_BACKEND_BUILD_SHA: 'a'.repeat(40),
    },
  });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const health = await fetch(baseUrl + '/healthz');
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), {
    ok: true,
    service: 'hsocrack-web',
    buildSha: 'a'.repeat(40),
  });

  const page = await fetch(baseUrl + '/');
  assert.equal(page.status, 200);
  const markup = await page.text();
  assert.match(markup, /<title>HSoCrack<\/title>/);
  assert.match(markup, /class="button discord-button"/);
  assert.match(markup, /href="\/auth\/discord"/);
  assert.match(markup, /Login with Discord/);
  const removedMinecraftRoute = await fetch(baseUrl + '/minecraft/connect');
  assert.equal(removedMinecraftRoute.status, 404);
  assert.ok(markup.includes('<link rel="icon" href="/favicon.svg?v=hso-app-icon">'));
  assert.match(markup, /background-image:url\("\/assets\/web\/d8680b1c1576ecc8\.svg"\)/);
  assert.match(markup, /place-items:center/);
  assert.match(markup, /height:100dvh/);
  assert.match(markup, /overflow:hidden/);
  assert.match(markup, /\.button\.discord-button\{(?:position:relative;isolation:isolate;)?display:inline-flex;align-items:center;justify-content:center;gap:12px;width:min\(264px,calc\(100vw - 40px\)\);min-height:54px/);
  assert.match(markup, /\.discord-icon\{display:block;width:24px;height:auto;flex:0 0 24px;object-fit:contain\}/);
  assert.match(markup, /\.button\.discord-button:focus-visible\{outline:3px solid rgba\(255,255,255,\.92\);outline-offset:4px\}/);
  assert.match(markup, /\.button\.discord-button::before\{position:absolute;z-index:-1;inset:-7px;border-radius:inherit;background:#5865f2;filter:blur\(13px\);opacity:0;transform:scale\(\.92\);transition:opacity \.36s cubic-bezier\(\.2,\.7,\.2,1\),transform \.36s cubic-bezier\(\.2,\.7,\.2,1\);pointer-events:none;content:""\}/);
  assert.match(markup, /\.button\.discord-button:hover::before,\.button\.discord-button:focus-visible::before\{opacity:\.82;transform:scale\(1\)\}/);
  assert.match(markup, /@media\(prefers-reduced-motion:reduce\)\{\.button\.discord-button,\.button\.discord-button::before\{transition:none\}\}/);
  assert.match(markup, /\.button\.discord-button:hover\{background:#5865f2;box-shadow:0 0 0 1px rgba\(88,101,242,\.34\),0 0 16px rgba\(88,101,242,\.62\),0 0 34px rgba\(88,101,242,\.38\),inset 0 1px 0 rgba\(255,255,255,\.13\);transform:translateY\(-1px\)\}/);
  assert.doesNotMatch(markup, /\.button\.discord-button:hover\{background:#4752c4/);
  assert.match(markup, /transition:opacity \.36s cubic-bezier\(\.2,\.7,\.2,1\),transform \.36s cubic-bezier\(\.2,\.7,\.2,1\)/);
  assert.ok(markup.includes('src="/assets/web/5abc27131b4da101245e010771dff1cdbefd7f38.svg"'));
  assert.ok(markup.includes('@font-face{font-family:"ABC Ginto Discord Nord";src:url("/assets/web/67110b10efb84547ce5e8ef7_ABCGintoDiscordNord-Bold.woff2") format("woff2");font-style:normal;font-weight:700;font-display:swap}'));
  assert.match(markup, /font-family:"ABC Ginto Discord Nord","gg sans","Noto Sans","Helvetica Neue",Arial,sans-serif;font-size:15px;font-weight:700/);
  assert.match(markup, /\.button\.discord-button span\{white-space:nowrap\}/);
  assert.match(markup, /\.button\.discord-button\{[^}]*font-weight:700/);
  assert.doesNotMatch(markup, /<svg class="discord-icon"/);
  assert.doesNotMatch(markup, /position:absolute;left:17px;top:50%/);
  assert.doesNotMatch(markup, /radial-gradient|Your people|Private messaging|Member Space|web service online/i);
  assert.match(page.headers.get('content-security-policy'), /img-src 'self'/);
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
  assert.match(page.headers.get('x-robots-tag'), /noindex/);
  assert.equal(page.headers.get('x-download-options'), 'noopen');
  assert.equal(page.headers.get('x-permitted-cross-domain-policies'), 'none');
  assert.equal(page.headers.get('x-dns-prefetch-control'), 'off');
  assert.equal(page.headers.get('cross-origin-opener-policy'), 'same-origin-allow-popups');
  assert.equal(page.headers.get('cross-origin-resource-policy'), 'same-origin');
  assert.match(page.headers.get('content-security-policy'), /object-src 'none'/);

  const missing = await fetch(baseUrl + '/not-a-route');
  assert.equal(missing.status, 404);
});


test('allows credentialed Pages API requests only from the configured frontend origin', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-pages-cors-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const server = createWebServer({
    store,
    env: {
      WEB_FRONTEND_ORIGINS: 'https://palabok13418.github.io',
    },
  });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const allowedOrigin = 'https://palabok13418.github.io';
  const preflight = await fetch(baseUrl + '/api/session', {
    method: 'OPTIONS',
    headers: {
      Origin: allowedOrigin,
      'Access-Control-Request-Method': 'GET',
      'Access-Control-Request-Headers': 'accept,authorization',
    },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), allowedOrigin);
  assert.equal(preflight.headers.get('access-control-allow-credentials'), 'true');
  assert.match(preflight.headers.get('access-control-allow-headers'), /authorization/i);
  assert.equal(preflight.headers.get('cross-origin-resource-policy'), 'cross-origin');

  const session = await fetch(baseUrl + '/api/session', {
    headers: { Origin: allowedOrigin, Accept: 'application/json' },
  });
  assert.equal(session.status, 401);
  assert.equal(session.headers.get('access-control-allow-origin'), allowedOrigin);
  assert.deepEqual(await session.json(), { ok: false, error: 'UNAUTHORIZED' });

  const untrustedPreflight = await fetch(baseUrl + '/api/session', {
    method: 'OPTIONS',
    headers: {
      Origin: 'https://example.invalid',
      'Access-Control-Request-Method': 'GET',
    },
  });
  assert.equal(untrustedPreflight.status, 403);
  assert.equal(untrustedPreflight.headers.get('access-control-allow-origin'), null);
});


test('serves the original HSoCrack Discord application icon bytes as the site favicon', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-favicon-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const iconBytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]);
  const fetchImpl = async (url, options = {}) => {
    const target = String(url);
    if (target === 'https://discord.com/api/v10/applications/@me') {
      assert.equal(options.headers.Authorization, 'Bot private-test-token');
      return new Response(JSON.stringify({ id: '1582977609359294616', icon: 'hso-app-icon-hash' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (target === 'https://cdn.discordapp.com/app-icons/1582977609359294616/hso-app-icon-hash.png?size=128') {
      return new Response(iconBytes, { status: 200, headers: { 'Content-Type': 'image/png' } });
    }
    throw new Error('Unexpected favicon request: ' + target);
  };
  const server = createWebServer({ env: { DISCORD_TOKEN: 'private-test-token' }, store, fetchImpl, logger: { warn() {} } });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const response = await fetch(baseUrl + '/favicon.svg');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'image/svg+xml; charset=utf-8');
  assert.equal(response.headers.get('cross-origin-resource-policy'), 'cross-origin');
  const favicon = await response.text();
  assert.match(favicon, /<svg[^>]+viewBox="0 0 128 128"/);
  assert.match(favicon, /<rect x="2" y="2" width="124" height="124" rx="28"/);
  assert.match(favicon, /<rect width="128" height="128" rx="30"/);
  assert.ok(favicon.includes('data:image/png;base64,' + iconBytes.toString('base64')));
  assert.equal(response.headers.get('cache-control'), 'public, max-age=300, stale-while-revalidate=60');

  const head = await fetch(baseUrl + '/favicon.svg', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-type'), 'image/svg+xml; charset=utf-8');
  assert.ok(Number(head.headers.get('content-length')) > iconBytes.length);
});

test('does not invent a favicon when the Discord application has no icon', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-favicon-fallback-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const server = createWebServer({ env: {}, store, logger: { warn() {} } });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const response = await fetch(baseUrl + '/favicon.svg');
  assert.equal(response.status, 503);
  assert.equal(response.headers.get('content-type'), 'text/plain; charset=utf-8');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(await response.text(), 'Discord application icon unavailable');
});

test('serves the repository SVG login background as an image', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-background-'));
  const imagePath = path.join(directory, 'd8680b1c1576ecc8.svg');
  const imageBytes = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2"><rect width="2" height="2" fill="#5865f2"/></svg>');
  fs.writeFileSync(imagePath, imageBytes);
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const server = createWebServer({ env: { WEB_LOGIN_BACKGROUND_FILE: imagePath }, store });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const response = await fetch(baseUrl + '/assets/web/d8680b1c1576ecc8.svg');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'image/svg+xml; charset=utf-8');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), imageBytes);

  const head = await fetch(baseUrl + '/assets/web/d8680b1c1576ecc8.svg', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-length'), String(imageBytes.length));
});

test('serves the Discord sign-in logo from its repository SVG asset', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-discord-logo-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const server = createWebServer({ store, env: {} });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const expected = fs.readFileSync(path.join(process.cwd(), 'assets/web/5abc27131b4da101245e010771dff1cdbefd7f38.svg'));
  const response = await fetch(baseUrl + '/assets/web/5abc27131b4da101245e010771dff1cdbefd7f38.svg');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'image/svg+xml; charset=utf-8');
  assert.equal(response.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), expected);

  const head = await fetch(baseUrl + '/assets/web/5abc27131b4da101245e010771dff1cdbefd7f38.svg', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-length'), String(expected.length));
});

test('serves the Discord login font as a WOFF2 asset', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-discord-font-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const server = createWebServer({ store, env: {} });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const expected = fs.readFileSync(path.join(process.cwd(), 'assets/web/67110b10efb84547ce5e8ef7_ABCGintoDiscordNord-Bold.woff2'));
  const response = await fetch(baseUrl + '/assets/web/67110b10efb84547ce5e8ef7_ABCGintoDiscordNord-Bold.woff2');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'font/woff2');
  assert.equal(response.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), expected);

  const head = await fetch(baseUrl + '/assets/web/67110b10efb84547ce5e8ef7_ABCGintoDiscordNord-Bold.woff2', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-length'), String(expected.length));
});

test('keeps Discord sign-in disabled until private credentials and an allowlist exist', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-auth-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const server = createWebServer({ env: {}, store });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const home = await fetch(baseUrl + '/');
  assert.equal(home.status, 200);
  const homeMarkup = await home.text();
  assert.match(homeMarkup, /Discord sign-in is not configured yet/);
  assert.equal(homeMarkup.includes('href="/auth/discord"'), false);

  const response = await fetch(baseUrl + '/auth/discord');
  assert.equal(response.status, 503);
  const responseMarkup = await response.text();
  assert.match(responseMarkup, /Discord sign-in needs private OAuth and allowlist settings/);
  assert.equal(responseMarkup.includes('href="/auth/discord"'), false);
});


test("uses the Vercel URL as the default Discord OAuth callback despite a legacy Render URL", async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-default-redirect-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const env = {
    DISCORD_CLIENT_ID: 'stale-client-id',
    DISCORD_OAUTH_CLIENT_SECRET: 'oauth-client-secret',
    RENDER_EXTERNAL_URL: 'https://hsocrack.onrender.com',
    DISCORD_GUILD_ID: '12345678901234567',
    DISCORD_TOKEN: 'private-bot-token',
    WEB_ALLOWED_DISCORD_USERNAMES: 'approved',
  };
  const server = createWebServer({ env, store });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const home = await fetch(baseUrl + '/');
  const pageMarkup = await home.text();
  assert.match(pageMarkup, /id="hso-open-login" class="hso-open-login-link"/);
  assert.match(pageMarkup, /id="hso-login-overlay" class="hso-login-overlay" hidden/);
  assert.match(pageMarkup, /role="dialog" aria-modal="true" aria-labelledby="hso-login-title"/);
  assert.match(pageMarkup, /class="button discord-button"/);
  assert.match(pageMarkup, /Login with Discord/);
  assert.match(pageMarkup, /class="button discord-button" href="\/auth\/discord">[\s\S]*?<\/a><button id="hso-open-login" class="hso-open-login-link" type="button">Log in<\/button><div id="hso-login-overlay"/);
  assert.doesNotMatch(pageMarkup.slice(pageMarkup.indexOf('id="hso-login-overlay"')), /class="button discord-button"/);
  assert.ok(pageMarkup.includes('<img class="discord-icon" src="/assets/web/5abc27131b4da101245e010771dff1cdbefd7f38.svg"'));
  assert.match(pageMarkup, /#5865f2/);
  assert.match(pageMarkup, /<button class="button hso-password-login" type="submit">Sign In<\/button>/);
  assert.doesNotMatch(pageMarkup, /Sign in with password/);
  assert.match(pageMarkup, /hso-passkey-icon" aria-hidden="true">passkey<\/span><span>Sign in with passkey/);
  assert.match(pageMarkup, /fonts\.googleapis\.com\/css2\?family=Material\+Symbols\+Outlined/);
  assert.match(pageMarkup, /\.hso-login-dialog\{[^}]*border:1px solid/);
  assert.match(pageMarkup, /\.hso-login-form\{[^}]*border:0/);
  assert.match(pageMarkup, /\.hso-login-form input\{[^}]*border:0/);
  assert.match(pageMarkup, /\.hso-login-form button\{[^}]*border:0/);
  assert.match(pageMarkup, /\.hso-login-close\{[^}]*border:0/);
  assert.match(pageMarkup, /font-family:"Material Symbols Outlined"/);

  const response = await fetch(baseUrl + '/auth/discord', { redirect: 'manual' });
  assert.equal(response.status, 302);
  const authorization = new URL(response.headers.get('location'));
  assert.equal(authorization.origin, 'https://discord.com');
  assert.equal(authorization.pathname, '/oauth2/authorize');
  assert.equal(authorization.searchParams.get('client_id'), '1582977609359294616');
  assert.equal(authorization.searchParams.get('response_type'), 'code');
  assert.equal(
    authorization.searchParams.get('redirect_uri'),
    'https://hsocrack.vercel.app',
  );
  assert.equal(authorization.searchParams.get('scope'), 'identify email connections');
});

test('pins Deplexo-hosted OAuth to the Deplexo callback even when a stale Kravn URL is configured', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-deplexo-oauth-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const expectedRedirect = 'https://hsocrack.de.deplexo.com';
  const env = {
    DISCORD_OAUTH_CLIENT_SECRET: 'oauth-client-secret',
    WEB_DISCORD_REDIRECT_URI: 'https://7df9da61.bots.kravn.org',
    DISCORD_GUILD_ID: '12345678901234567',
    DISCORD_TOKEN: 'private-bot-token',
    WEB_ALLOWED_DISCORD_USERNAMES: 'approved',
    WEB_APP_DATA_FILE: path.join(directory, 'webapp.json'),
  };
  let exchangedRedirect = '';
  const fetchImpl = async (url, options = {}) => {
    const target = String(url);
    if (target.endsWith('/oauth2/token')) {
      const form = new URLSearchParams(options.body);
      exchangedRedirect = form.get('redirect_uri');
      assert.equal(exchangedRedirect, expectedRedirect);
      assert.equal(form.get('client_secret'), 'oauth-client-secret');
      assert.ok(form.get('code_verifier'));
      return new Response(JSON.stringify({ access_token: 'oauth-user-token' }), { status: 200 });
    }
    if (target.endsWith('/users/@me')) {
      return new Response(JSON.stringify({
        id: '23456789012345678',
        username: 'approved',
        global_name: 'Approved Member',
        email: 'approved@example.test',
        verified: true,
      }), { status: 200 });
    }
    if (target.includes('/guilds/' + env.DISCORD_GUILD_ID + '/members/')) {
      return new Response(JSON.stringify({ pending: false }), { status: 200 });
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
    logger: { info() {}, warn() {}, error() {} },
  });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const start = await requestWithHost(baseUrl, '/auth/discord', 'hsocrack.de.deplexo.com');
  assert.equal(start.status, 302);
  const authorization = new URL(start.headers.location);
  assert.equal(authorization.searchParams.get('client_id'), '1582977609359294616');
  assert.equal(authorization.searchParams.get('response_type'), 'code');
  assert.equal(authorization.searchParams.get('redirect_uri'), expectedRedirect);
  assert.equal(authorization.searchParams.get('scope'), 'identify email connections');
  assert.equal(authorization.searchParams.get('code_challenge_method'), 'S256');

  const state = authorization.searchParams.get('state');
  assert.ok(state);
  const cookies = (start.headers['set-cookie'] || [])
    .map((value) => value.split(';', 1)[0])
    .join('; ');
  assert.match(cookies, /__Host-hso_oauth_state=/);
  assert.match(cookies, /__Host-hso_oauth_verifier=/);

  const callback = await requestWithHost(
    baseUrl,
    '/?code=mock-code&state=' + encodeURIComponent(state),
    'hsocrack.de.deplexo.com',
    { Cookie: cookies },
  );
  assert.equal(callback.status, 302);
  assert.equal(callback.headers.location, '/');
  assert.equal(exchangedRedirect, expectedRedirect);
  assert.ok(store.getUser('23456789012345678'));
});

test('links an approved Discord account with one-time state and PKCE', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-oauth-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const env = {
    DISCORD_CLIENT_ID: '1582977609359294616',
    DISCORD_OAUTH_CLIENT_SECRET: 'oauth-client-secret',
    WEB_DISCORD_REDIRECT_URI: 'https://hsocrack.onrender.com',
    DISCORD_GUILD_ID: '12345678901234567',
    DISCORD_TOKEN: 'private-bot-token',
    WEB_ALLOWED_DISCORD_USERNAMES: 'approved',
    WEB_APPROVED_GREETING_NAMES: '{"approved":"Alex"}',
    WEB_APP_DATA_FILE: path.join(directory, 'webapp.json'),
  };
  let receivedVerifier = '';
  const fetchImpl = async (url, options = {}) => {
    const target = String(url);
    if (target.endsWith('/oauth2/token')) {
      const form = new URLSearchParams(options.body);
      receivedVerifier = form.get('code_verifier');
      assert.equal(form.get('client_secret'), 'oauth-client-secret');
      assert.equal(form.get('redirect_uri'), env.WEB_DISCORD_REDIRECT_URI);
      return new Response(JSON.stringify({ access_token: 'oauth-user-token' }), { status: 200 });
    }
    if (target.endsWith('/users/@me')) {
      assert.equal(options.headers.Authorization, 'Bearer oauth-user-token');
      return new Response(JSON.stringify({
        id: '23456789012345678',
        username: 'approved',
        global_name: 'Approved Member',
        email: 'approved@example.test',
        verified: true,
        avatar: 'avatar-hash',
      }), { status: 200 });
    }
    if (target.includes('/guilds/' + env.DISCORD_GUILD_ID + '/members/')) {
      assert.equal(options.headers.Authorization, 'Bot private-bot-token');
      return new Response(JSON.stringify({
        pending: false,
        user: {
          id: '23456789012345678',

    }
    if (target === 'https://cdn.discordapp.com/avatars/23456789012345678/avatar-hash.png?size=128') {
      return new Response(new Uint8Array([137, 80, 78, 71]), {
        status: 200,
        headers: { 'Content-Type': 'image/png' },
      });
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
  const server = createWebServer({ env, store, fetchImpl, logger: { warn() {} } });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const start = await fetch(baseUrl + '/auth/discord', { redirect: 'manual' });
  assert.equal(start.status, 302);
  const authorization = new URL(start.headers.get('location'));
  assert.equal(authorization.searchParams.get('client_id'), env.DISCORD_CLIENT_ID);
  assert.equal(authorization.searchParams.get('redirect_uri'), 'https://hsocrack.onrender.com');
  assert.equal(authorization.searchParams.get('scope'), 'identify email connections');
  assert.equal(authorization.searchParams.get('code_challenge_method'), 'S256');
  const state = authorization.searchParams.get('state');
  assert.ok(state);
  const initialCookies = cookieHeader(start);
  const verifierFromCookie = initialCookies.match(/__Host-hso_oauth_verifier=([^;]+)/)?.[1];
  assert.ok(verifierFromCookie);

  const callback = await fetch(
    baseUrl + '/?code=mock-code&state=' + encodeURIComponent(state),
    { headers: { Cookie: initialCookies }, redirect: 'manual' },
  );
  assert.equal(callback.status, 302);
  assert.equal(callback.headers.get('location'), '/');
  assert.equal(receivedVerifier, verifierFromCookie);

  const sessionCookie = cookieHeader(callback)
    .split('; ')
    .find((part) => part.startsWith('__Host-hso_session='));
  assert.ok(sessionCookie);
  const sessionResponse = await fetch(baseUrl + '/api/session', {
    headers: { Cookie: sessionCookie, Accept: 'application/json' },
  });
  assert.equal(sessionResponse.status, 200);
  const sessionPayload = await sessionResponse.json();
  assert.equal(sessionPayload.user.avatarDecorationUrl,
    'https://cdn.discordapp.com/avatar-decoration-presets/a_test_discord_frame.png');
  assert.equal(store.getUser('23456789012345678')?.discordAvatarDecorationAsset, 'a_test_discord_frame');
  assert.ok(Number(store.getUser('23456789012345678')?.discordAvatarDecorationCheckedAtMs) > 0);
  const home = await fetch(baseUrl + '/', { headers: { Cookie: sessionCookie } });
  assert.equal(home.status, 200);
  const signedInMarkup = await home.text();
  assert.match(signedInMarkup, /<h1 id="dashboard-greeting" data-name="Alex">[^<]*Alex\.<\/h1>/);
  assert.match(signedInMarkup, /<strong id="dashboard-account-name" class="dashboard-account-name">Approved Member<\/strong>/);
  assert.match(signedInMarkup, /@approved/);
  assert.doesNotMatch(signedInMarkup, /data-name="Approved Member"/);
  assert.match(signedInMarkup, /src="\/api\/account\/avatar"/);
  assert.equal(store.getUser('23456789012345678')?.avatarUrl, '/api/account/avatar');
  assert.equal(store.getUser('23456789012345678')?.discordAvatarHash, 'avatar-hash');
  assert.equal(store.getUser('23456789012345678')?.discordAvatarDecorationAsset, 'a_test_discord_frame');
  assert.match(signedInMarkup, /src="https:\/\/cdn\.discordapp\.com\/avatar-decoration-presets\/a_test_discord_frame\.png"/);
  assert.equal((signedInMarkup.match(/class="discord-avatar-decoration"/g) || []).length, 2);
  assert.equal((signedInMarkup.match(/a_test_discord_frame/g) || []).length, 2);
  assert.match(signedInMarkup, /id="dashboard-account-avatar"/);
  assert.match(signedInMarkup, /id="hso-account-discord-avatar"/);
  const avatar = await fetch(baseUrl + '/api/account/avatar', { headers: { Cookie: sessionCookie } });
  assert.equal(avatar.status, 200);
  assert.equal(avatar.headers.get('content-type'), 'image/png');
  assert.equal(avatar.headers.get('cross-origin-resource-policy'), 'cross-origin');
  assert.equal((await avatar.arrayBuffer()).byteLength, 4);
  assert.equal(store.getUser('23456789012345678')?.emailVerified, true);
});


test('accepts the site root as an alternate Discord OAuth callback', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-root-callback-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const redirectUri = 'https://hsocrack.onrender.com';
  const env = {
    DISCORD_CLIENT_ID: '1582977609359294616',
    DISCORD_OAUTH_CLIENT_SECRET: 'oauth-client-secret',
    WEB_DISCORD_REDIRECT_URI: redirectUri,
    DISCORD_GUILD_ID: '12345678901234567',
    DISCORD_TOKEN: 'private-bot-token',
    WEB_ALLOWED_DISCORD_USERNAMES: 'approved',
    WEB_APP_DATA_FILE: path.join(directory, 'webapp.json'),
  };
  const fetchImpl = async (url, options = {}) => {
    const target = String(url);
    if (target.endsWith('/oauth2/token')) {
      const form = new URLSearchParams(options.body);
      assert.equal(form.get('redirect_uri'), redirectUri);
      assert.ok(form.get('code_verifier'));
      return new Response(JSON.stringify({ access_token: 'oauth-user-token' }), { status: 200 });
    }
    if (target.endsWith('/users/@me')) {
      return new Response(JSON.stringify({
        id: '45678901234567890',
        username: 'approved',
        global_name: 'Root Callback Member',
        email: 'approved@example.test',
        verified: true,
      }), { status: 200 });
    }
    if (target.includes('/guilds/' + env.DISCORD_GUILD_ID + '/members/')) {
      return new Response(JSON.stringify({ pending: false }), { status: 200 });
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
  const server = createWebServer({ env, store, fetchImpl, logger: { warn() {} } });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const start = await fetch(baseUrl + '/auth/discord', { redirect: 'manual' });
  assert.equal(start.status, 302);
  const authorization = new URL(start.headers.get('location'));
  assert.equal(authorization.searchParams.get('redirect_uri'), redirectUri);
  const state = authorization.searchParams.get('state');
  const callback = await fetch(
    baseUrl + '/?code=mock-code&state=' + encodeURIComponent(state),
    { headers: { Cookie: cookieHeader(start) }, redirect: 'manual' },
  );
  assert.equal(callback.status, 302);
  assert.equal(callback.headers.get('location'), '/');

  const sessionCookie = cookieHeader(callback)
    .split('; ')
    .find((part) => part.startsWith('__Host-hso_session='));
  assert.ok(sessionCookie);
  const home = await fetch(baseUrl + '/', { headers: { Cookie: sessionCookie } });
  const signedInMarkup = await home.text();
  assert.match(signedInMarkup, /Root Callback Member/);
  assert.match(signedInMarkup, /@approved/);
});

test('website sign-in verifies membership before Xbox and completes whitelist-only login for non-dashboard members', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-minecraft-website-login-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const clientIp = '203.0.113.78';
  const env = {
    DISCORD_CLIENT_ID: '1582977609359294616',
    DISCORD_OAUTH_CLIENT_SECRET: 'oauth-client-secret',
    WEB_DISCORD_REDIRECT_URI: 'https://hsocrack.vercel.app',
    DISCORD_GUILD_ID: '12345678901234567',
    DISCORD_TOKEN: 'private-bot-token',
    WEB_TRUST_PROXY: 'true',
  };
  const ipHash = createHash('sha256').update('hsocrack:ip-ban:v1:' + clientIp).digest('hex');
  store.addAccessBan({ ipHash });

  const checkOrder = [];
  const fetchImpl = async (url, options = {}) => {
    const target = String(url);
    if (target.endsWith('/oauth2/token')) {
      const form = new URLSearchParams(options.body);
      assert.equal(form.get('client_secret'), env.DISCORD_OAUTH_CLIENT_SECRET);
      assert.equal(form.get('redirect_uri'), env.WEB_DISCORD_REDIRECT_URI);
      assert.ok(form.get('code_verifier')?.length > 20);
      return new Response(JSON.stringify({
        access_token: 'website-xbox-access-token',
        refresh_token: 'website-xbox-refresh-token',
        expires_in: 3600,
      }), { status: 200 });
    }
    if (target.endsWith('/users/@me')) {
      return new Response(JSON.stringify({
        id: '45678901234567890',
        username: 'minecraft-member',
        global_name: 'Minecraft Member',
        email: 'minecraft-member@example.test',
        verified: true,
      }), { status: 200 });
    }
    if (target.includes('/guilds/' + env.DISCORD_GUILD_ID + '/members/')) {
      checkOrder.push('server-membership');
      return new Response(JSON.stringify({
        pending: false,
        roles: [],
        user: { id: '45678901234567890' },
      }), { status: 200 });
    }
    if (target.endsWith('/users/@me/connections')) {
      checkOrder.push('xbox-connection');
      return new Response(JSON.stringify([{
        id: 'verified-xbox-link',
        name: 'Whitelist Test Player',
        type: 'xbox',
        verified: true,
        revoked: false,
      }]), { status: 200 });
    }
    throw new Error('Unexpected mocked Discord request: ' + target);
  };

  const server = createWebServer({ env, store, fetchImpl, logger: { warn() {} } });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const forwardedHeaders = { 'X-Forwarded-For': clientIp };
  const start = await fetch(baseUrl + '/auth/discord', {
    headers: forwardedHeaders,
    redirect: 'manual',
  });
  assert.equal(start.status, 302);
  const authorization = new URL(start.headers.get('location'));
  assert.equal(authorization.searchParams.get('scope'), 'identify email connections');
  const state = authorization.searchParams.get('state');
  assert.ok(state);
  const initialCookies = cookieHeader(start);
  assert.match(initialCookies, /__Host-hso_device=/);

  const callback = await fetch(
    baseUrl + '/?code=website-login-code&state=' + encodeURIComponent(state),
    { headers: { ...forwardedHeaders, Cookie: initialCookies }, redirect: 'manual' },
  );
  assert.equal(callback.status, 200);
  assert.match(await callback.text(), /You have been whitelisted, you can close this site now\./);
  assert.deepEqual(checkOrder, ['server-membership', 'xbox-connection']);
  const user = store.getUser('45678901234567890');
  assert.equal(user?.minecraftXboxConnection?.name, 'Whitelist Test Player');
  assert.equal(user?.minecraftXboxConnection?.verified, true);
  assert.equal(user?.minecraftOAuthTokens?.accessToken, 'website-xbox-access-token');
  assert.equal(Object.keys(store.state.sessions).length, 0);
  assert.equal(store.isAccessBanned({ ipHash }), true);

  const landing = await fetch(baseUrl + '/', { headers: forwardedHeaders });
  assert.equal(landing.status, 200);
  assert.match(await landing.text(), /href="\/auth\/discord"/);
});

test('owner restore endpoint is no longer available', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-no-owner-restore-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const server = createWebServer({ env: {}, store, logger: { info() {}, warn() {} } });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const response = await fetch(baseUrl + '/auth/owner-unban', { redirect: 'manual' });
  assert.equal(response.status, 404);
});

test('whitelists a verified current server member without granting dashboard access or creating an access ban', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-member-whitelist-only-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const clientIp = '203.0.113.44';
  const env = {
    DISCORD_CLIENT_ID: '1582977609359294616',
    DISCORD_OAUTH_CLIENT_SECRET: 'oauth-client-secret',
    WEB_DISCORD_REDIRECT_URI: 'https://hsocrack.vercel.app',
    DISCORD_GUILD_ID: '12345678901234567',
    DISCORD_TOKEN: 'private-bot-token',
    WEB_ALLOWED_DISCORD_USERNAMES: 'approved',
    WEB_TRUST_PROXY: 'true',
  };
  const fetchImpl = async (url) => {
    const target = String(url);
    if (target.endsWith('/oauth2/token')) {
      return new Response(JSON.stringify({
        access_token: 'oauth-user-token',
        refresh_token: 'oauth-user-refresh-token',
        expires_in: 3600,
      }), { status: 200 });
    }
    if (target.endsWith('/users/@me')) {
      return new Response(JSON.stringify({
        id: '34567890123456789',
        username: 'not-approved',
        email: 'intruder@example.test',
        verified: true,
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
  const server = createWebServer({ env, store, fetchImpl, logger: { warn() {} } });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const forwardedHeaders = { 'X-Forwarded-For': clientIp };
  const start = await fetch(baseUrl + '/auth/discord', { headers: forwardedHeaders, redirect: 'manual' });
  assert.equal(start.status, 302);
  const authorization = new URL(start.headers.get('location'));
  assert.equal(authorization.searchParams.get('scope'), 'identify email connections');
  const initialCookies = cookieHeader(start);
  const callback = await fetch(
    baseUrl + '/?code=mock-code&state=' + encodeURIComponent(authorization.searchParams.get('state')),
    { headers: { ...forwardedHeaders, Cookie: initialCookies }, redirect: 'manual' },
  );
  assert.equal(callback.status, 200);
  assert.match(await callback.text(), /You have been whitelisted, you can close this site now\./);
  assert.equal(store.getUser('34567890123456789')?.minecraftXboxConnection?.verified, true);
  assert.equal(store.getUser('34567890123456789')?.minecraftXboxConnection?.name, 'Verified Test Gamertag');
  assert.equal(Object.keys(store.state.sessions).length, 0);
  assert.deepEqual(store.getAccessBanCounts(), { ips: 0, devices: 0 });
});

test('requires same-origin POST to /auth/logout and clears the active session', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-logout-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const user = {
    discordId: '56789012345678901',
    username: 'logout-member',
    globalName: 'Logout Member',
    avatarUrl: '',
  };
  const rawSession = 'test-session-token-for-logout';
  store.saveUser(user);
  store.createSession(rawSession, user.discordId);
  const server = createWebServer({ env: {}, store });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const getResponse = await fetch(baseUrl + '/auth/logout', {
    headers: { Cookie: '__Host-hso_session=' + rawSession },
    redirect: 'manual',
  });
  assert.equal(getResponse.status, 405);
  assert.notEqual(store.getUserForSession(rawSession), null);

  const response = await fetch(baseUrl + '/auth/logout', {
    method: 'POST',
    headers: {
      Cookie: '__Host-hso_session=' + rawSession,
      Origin: baseUrl,
      'X-Forwarded-Proto': 'http',
    },
    redirect: 'manual',
  });
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), '/');
  assert.match(response.headers.get('set-cookie'), /__Host-hso_session=.*Max-Age=0/);
  assert.equal(store.getUserForSession(rawSession), null);

  const postUser = {
    discordId: '67890123456789012',
    username: 'post-logout-member',
    globalName: 'Post Logout Member',
    avatarUrl: '',
  };
  const postSession = 'test-session-token-for-post-logout';
  store.saveUser(postUser);
  store.createSession(postSession, postUser.discordId);
  const postResponse = await fetch(baseUrl + '/auth/logout', {
    method: 'POST',
    headers: {
      Cookie: '__Host-hso_session=' + postSession,
      Origin: baseUrl,
      'X-Forwarded-Proto': 'http',
    },
    redirect: 'manual',
  });
  assert.equal(postResponse.status, 303);
  assert.equal(postResponse.headers.get('location'), '/');
  assert.equal(store.getUserForSession(postSession), null);

  const proxySession = 'test-session-token-for-untrusted-forwarded-host';
  store.createSession(proxySession, postUser.discordId);
  const proxyResponse = await fetch(baseUrl + '/auth/logout', {
    method: 'POST',
    headers: {
      Cookie: '__Host-hso_session=' + proxySession,
      Host: new URL(baseUrl).host,
      Origin: 'https://members.hso.example',
      'X-Forwarded-Host': 'members.hso.example',
      'X-Forwarded-Proto': 'https',
    },
    redirect: 'manual',
  });
  assert.equal(proxyResponse.status, 403);
  assert.notEqual(store.getUserForSession(proxySession), null);

  const fetchMetadataSession = 'test-session-token-for-fetch-metadata-logout';
  store.createSession(fetchMetadataSession, postUser.discordId);
  const fetchMetadataResponse = await fetch(baseUrl + '/auth/logout', {
    method: 'POST',
    headers: {
      Cookie: '__Host-hso_session=' + fetchMetadataSession,
      'Sec-Fetch-Site': 'same-origin',
    },
    redirect: 'manual',
  });
  assert.equal(fetchMetadataResponse.status, 303);
  assert.equal(fetchMetadataResponse.headers.get('location'), '/');
  assert.equal(store.getUserForSession(fetchMetadataSession), null);

  const blockedSession = 'test-session-token-for-invalid-origin';
  store.createSession(blockedSession, postUser.discordId);
  const blockedResponse = await fetch(baseUrl + '/auth/logout', {
    method: 'POST',
    headers: {
      Cookie: '__Host-hso_session=' + blockedSession,
      Origin: 'https://attacker.example',
    },
    redirect: 'manual',
  });
  assert.equal(blockedResponse.status, 403);
  assert.notEqual(store.getUserForSession(blockedSession), null);

  const home = await fetch(baseUrl + '/', {
    headers: { Cookie: '__Host-hso_session=' + rawSession },
  });
  const markup = await home.text();
  assert.match(markup, /Discord sign-in is not configured yet/);
  assert.equal(markup.includes('href="/auth/discord"'), false);
  assert.doesNotMatch(markup, /Logout Member|@logout-member/);
});


test('allows credentialed GitHub Pages sign-out and returns 204 after revoking the bearer session', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-pages-logout-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const user = {
    discordId: '78901234567890123',
    username: 'pages-logout-member',
    globalName: 'Pages Logout Member',
    avatarUrl: '',
  };
  const rawSession = 'test-session-token-for-pages-logout-1234567890123456';
  store.saveUser(user);
  store.createSession(rawSession, user.discordId);
  const frontendOrigin = 'https://palabok13418.github.io';
  const server = createWebServer({
    env: { WEB_FRONTEND_ORIGINS: frontendOrigin },
    store,
  });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    store.destroy();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const response = await fetch(baseUrl + '/auth/logout', {
    method: 'POST',
    headers: {
      Origin: frontendOrigin,
      Authorization: 'Bearer ' + rawSession,
    },
    redirect: 'manual',
  });
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('access-control-allow-origin'), frontendOrigin);
  assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
  assert.match(response.headers.get('set-cookie'), /__Host-hso_session=.*Max-Age=0/);
  assert.equal(store.getUserForSession(rawSession), null);
});


test('prefers immutable Discord IDs over usernames for first-time enrollment', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-id-allowlist-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const env = {
    DISCORD_OAUTH_CLIENT_SECRET: 'oauth-client-secret',
    WEB_DISCORD_REDIRECT_URI: 'https://hsocrack.onrender.com',
    DISCORD_GUILD_ID: '12345678901234567',
    DISCORD_TOKEN: 'private-bot-token',
    WEB_ALLOWED_DISCORD_USERNAMES: 'approved',
    WEB_ALLOWED_DISCORD_USER_IDS: '23456789012345678',
  };
  const fetchImpl = async (url) => {
    const target = String(url);
    if (target.endsWith('/oauth2/token')) return new Response(JSON.stringify({ access_token: 'oauth-user-token' }), { status: 200 });
    if (target.endsWith('/users/@me')) return new Response(JSON.stringify({ id: '34567890123456789', username: 'approved' }), { status: 200 });
    if (target.includes('/guilds/' + env.DISCORD_GUILD_ID + '/members/')) return new Response(JSON.stringify({ pending: false, roles: [] }), { status: 200 });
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
  const server = createWebServer({ env, store, fetchImpl, logger: { warn() {}, info() {} } });
  const baseUrl = await listen(server);
  context.after(() => { server.close(); fs.rmSync(directory, { recursive: true, force: true }); });
  const start = await fetch(baseUrl + '/auth/discord', { redirect: 'manual' });
  const authorization = new URL(start.headers.get('location'));
  const callback = await fetch(baseUrl + '/?code=mock-code&state=' + encodeURIComponent(authorization.searchParams.get('state')),
    { headers: { Cookie: cookieHeader(start) }, redirect: 'manual' });
  assert.equal(callback.status, 200);
  assert.ok((await callback.text()).includes('You have been whitelisted, you can close this site now.'));
  const saved = store.getUser('34567890123456789');
  assert.equal(saved?.minecraftXboxConnection?.verified, true);
  assert.equal(saved?.minecraftXboxConnection?.name, 'Verified Test Gamertag');
  assert.equal(Object.keys(store.state.sessions).length, 0);
});

test('accepts a first-time Discord member by immutable user ID after a username change', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-id-approved-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const env = {
    DISCORD_OAUTH_CLIENT_SECRET: 'oauth-client-secret',
    WEB_DISCORD_REDIRECT_URI: 'https://hsocrack.onrender.com',
    DISCORD_GUILD_ID: '12345678901234567',
    DISCORD_TOKEN: 'private-bot-token',
    WEB_ALLOWED_DISCORD_USER_IDS: '23456789012345678',
  };
  const fetchImpl = async (url) => {
    const target = String(url);
    if (target.endsWith('/oauth2/token')) return new Response(JSON.stringify({ access_token: 'oauth-user-token' }), { status: 200 });
    if (target.endsWith('/users/@me')) return new Response(JSON.stringify({ id: '23456789012345678', username: 'renamed-user' }), { status: 200 });
    if (target.includes('/guilds/' + env.DISCORD_GUILD_ID + '/members/')) return new Response(JSON.stringify({ pending: false }), { status: 200 });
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
  const server = createWebServer({ env, store, fetchImpl, logger: { warn() {}, info() {} } });
  const baseUrl = await listen(server);
  context.after(() => { server.close(); fs.rmSync(directory, { recursive: true, force: true }); });
  const start = await fetch(baseUrl + '/auth/discord', { redirect: 'manual' });
  const authorization = new URL(start.headers.get('location'));
  const callback = await fetch(baseUrl + '/?code=mock-code&state=' + encodeURIComponent(authorization.searchParams.get('state')),
    { headers: { Cookie: cookieHeader(start) }, redirect: 'manual' });
  assert.equal(callback.status, 302);
  assert.equal(store.getUser('23456789012345678').username, 'renamed-user');
});



test('grants first-time access to a non-original member who holds the required Discord role', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-role-approved-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const roleId = '1585749786731225138';
  const env = {
    DISCORD_OAUTH_CLIENT_SECRET: 'oauth-client-secret',
    WEB_DISCORD_REDIRECT_URI: 'https://hsocrack.onrender.com',
    DISCORD_GUILD_ID: '12345678901234567',
    DISCORD_TOKEN: 'private-bot-token',
    WEB_ALLOWED_DISCORD_USER_IDS: '23456789012345678',
    WEB_ALLOWED_DISCORD_USERNAMES: 'original-four',
  };
  const fetchImpl = async (url) => {
    const target = String(url);
    if (target.endsWith('/oauth2/token')) return new Response(JSON.stringify({ access_token: 'oauth-user-token' }), { status: 200 });
    if (target.endsWith('/users/@me')) {
      return new Response(JSON.stringify({
        id: '34567890123456789',
        username: 'role-holder',
        global_name: 'Role Holder',
      }), { status: 200 });
    }
    if (target.includes('/guilds/' + env.DISCORD_GUILD_ID + '/members/')) {
      return new Response(JSON.stringify({ pending: false, roles: [roleId] }), { status: 200 });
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
  const server = createWebServer({ env, store, fetchImpl, logger: { warn() {}, info() {} } });
  const baseUrl = await listen(server);
  context.after(() => { server.close(); fs.rmSync(directory, { recursive: true, force: true }); });

  const start = await fetch(baseUrl + '/auth/discord', { redirect: 'manual' });
  const authorization = new URL(start.headers.get('location'));
  const callback = await fetch(
    baseUrl + '/?code=mock-code&state=' + encodeURIComponent(authorization.searchParams.get('state')),
    { headers: { Cookie: cookieHeader(start) }, redirect: 'manual' },
  );
  assert.equal(callback.status, 302);
  assert.equal(store.getUser('34567890123456789')?.username, 'role-holder');
  const sessionCookie = cookieHeader(callback).split('; ').find((part) => part.startsWith('__Host-hso_session='));
  assert.ok(sessionCookie);
  const home = await fetch(baseUrl + '/', { headers: { Cookie: sessionCookie } });
  assert.equal(home.status, 200);
  assert.match(await home.text(), /Role Holder/);
});

test('lets a signed-in member revoke every web session without affecting another account', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-revoke-all-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const userId = '90123456789012345';
  const otherId = '81234567890123456';
  store.saveUser({ discordId: userId, username: 'member', globalName: 'Member' });
  store.saveUser({ discordId: otherId, username: 'other-member', globalName: 'Other Member' });
  store.createSession('current-web-session', userId);
  store.createSession('second-web-session', userId);
  store.createSession('unrelated-web-session', otherId);

  const server = createWebServer({ env: {}, store, logger: { warn() {} } });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const home = await fetch(baseUrl + '/', {
    headers: { Cookie: '__Host-hso_session=current-web-session' },
  });
  const markup = await home.text();
  assert.match(markup, /action="\/auth\/logout-all"/);
  assert.match(markup, /Sign out all web sessions/);

  const response = await fetch(baseUrl + '/auth/logout-all', {
    method: 'POST',
    headers: {
      Cookie: '__Host-hso_session=current-web-session',
      Origin: baseUrl,
      'X-Forwarded-Proto': 'http',
    },
    redirect: 'manual',
  });
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), '/');
  assert.match(response.headers.get('set-cookie'), /__Host-hso_session=.*Max-Age=0/);
  assert.equal(store.getUserForSession('current-web-session'), null);
  assert.equal(store.getUserForSession('second-web-session'), null);
  assert.equal(store.getUserForSession('unrelated-web-session')?.discordId, otherId);
});

test('rejects oversized Activity JSON bodies before parsing them', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-body-limit-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const server = createWebServer({ env: {}, store, logger: { warn() {} } });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const response = await fetch(baseUrl + '/api/activity/token', {
    method: 'POST',
    headers: {
      Origin: baseUrl,
      'X-Forwarded-Proto': 'http',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ code: 'x'.repeat(9000) }),
  });
  assert.equal(response.status, 413);
  assert.deepEqual(await response.json(), { ok: false, error: 'REQUEST_BODY_TOO_LARGE' });
});

test('rate-limits rapid Activity polling while allowing the normal one-second refresh rate', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-web-activity-limit-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const userId = '92345678901234567';
  const env = {
    DISCORD_OAUTH_CLIENT_SECRET: 'oauth-client-secret',
    DISCORD_GUILD_ID: '12345678901234567',
    DISCORD_TOKEN: 'private-bot-token',
  };
  const fetchImpl = async (url) => {
    const target = String(url);
    if (target.endsWith('/oauth2/token')) {
      return new Response(JSON.stringify({ access_token: 'discord-access-token', expires_in: 3600 }), { status: 200 });
    }
    if (target.endsWith('/users/@me')) {
      return new Response(JSON.stringify({ id: userId, username: 'activity-member' }), { status: 200 });
    }
    if (target.includes('/guilds/' + env.DISCORD_GUILD_ID + '/members/')) {
      return new Response(JSON.stringify({ user: { id: userId } }), { status: 200 });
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
    stateFile: path.join(directory, 'state.json'),
    logger: { warn() {}, info() {} },
  });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const authentication = await fetch(baseUrl + '/api/activity/token', {
    method: 'POST',
    headers: {
      Origin: baseUrl,
      'X-Forwarded-Proto': 'http',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ code: 'single-use-test-code' }),
  });
  assert.equal(authentication.status, 200);
  const { session_token: sessionToken } = await authentication.json();
  assert.ok(sessionToken);

  for (let index = 0; index < 15; index += 1) {
    const poll = await fetch(baseUrl + '/api/activity/now-playing', {
      headers: { Authorization: 'Bearer ' + sessionToken },
    });
    assert.equal(poll.status, 200);
  }
  const limited = await fetch(baseUrl + '/api/activity/now-playing', {
    headers: { Authorization: 'Bearer ' + sessionToken },
  });
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('retry-after'), '10');
});
