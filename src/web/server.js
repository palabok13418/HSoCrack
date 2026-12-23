import { createServer } from 'node:http';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const SESSION_COOKIE = '__Host-hso_session';
const STATE_COOKIE = '__Host-hso_oauth_state';
const VERIFIER_COOKIE = '__Host-hso_oauth_verifier';
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const AUTH_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_LOGINS = 8;
const DEFAULT_DISCORD_REDIRECT_URI = 'https://7df9da61.bots.kravn.org/auth/discord/callback';

function digest(value) {
  return createHash('sha256').update(String(value)).digest('hex');
}

function equalSecret(left, right) {
  const a = Buffer.from(String(left || ''));
  const b = Buffer.from(String(right || ''));
  return a.length === b.length && timingSafeEqual(a, b);
}

function parseCookies(header = '') {
  const output = Object.create(null);
  for (const part of String(header).split(';')) {
    const index = part.indexOf('=');
    if (index <= 0) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    try { output[name] = decodeURIComponent(value); } catch { /* Ignore malformed cookies. */ }
  }
  return output;
}

function cookie(name, value, maxAge) {
  return name + '=' + encodeURIComponent(value) +
    '; Path=/; Max-Age=' + maxAge + '; HttpOnly; Secure; SameSite=Lax';
}

function clearCookie(name) {
  return cookie(name, '', 0);
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

function normalizeUsername(value) {
  return String(value || '').trim().toLowerCase();
}

function allowedUsernames(env) {
  return new Set(String(env.WEB_ALLOWED_DISCORD_USERNAMES || '')
    .split(',')
    .map(normalizeUsername)
    .filter(Boolean));
}

function authConfiguration(env) {
  const clientId = String(env.DISCORD_CLIENT_ID || '1582977609359294616').trim();
  const clientSecret = String(env.DISCORD_OAUTH_CLIENT_SECRET || '').trim();
  const redirectUri = String(env.WEB_DISCORD_REDIRECT_URI || DEFAULT_DISCORD_REDIRECT_URI).trim();
  const guildId = String(env.DISCORD_GUILD_ID || '').trim();
  const botToken = String(env.DISCORD_TOKEN || '').trim();
  const usernames = allowedUsernames(env);
  return {
    clientId, clientSecret, redirectUri, guildId, botToken, usernames,
    ready: Boolean(clientId && clientSecret && redirectUri && guildId && botToken && usernames.size),
  };
}

export class WebStore {
  constructor(filePath = './data/webapp.json') {
    this.filePath = path.resolve(filePath);
    this.state = { version: 1, users: {}, sessions: {} };
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    try {
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      if (!parsed || typeof parsed !== 'object' || parsed.version !== 1 ||
          !parsed.users || typeof parsed.users !== 'object' ||
          !parsed.sessions || typeof parsed.sessions !== 'object') {
        throw new Error('Unsupported web account database format.');
      }
      this.state = parsed;
    } catch (error) {
      if (error.code !== 'ENOENT') {
        throw new Error('Could not read the private web account store: ' + error.message, { cause: error });
      }
    }
    this.removeExpiredSessions();
  }

  save() {
    const temporary = this.filePath + '.tmp';
    fs.writeFileSync(temporary, JSON.stringify(this.state, null, 2), { mode: 0o600 });
    fs.renameSync(temporary, this.filePath);
    fs.chmodSync(this.filePath, 0o600);
  }

  removeExpiredSessions(now = Date.now()) {
    let changed = false;
    for (const [key, session] of Object.entries(this.state.sessions)) {
      if (!session || Number(session.expiresAt) <= now) {
        delete this.state.sessions[key];
        changed = true;
      }
    }
    if (changed) this.save();
  }

  getUser(discordId) {
    return this.state.users[String(discordId)] || null;
  }

  saveUser(user) {
    this.state.users[user.discordId] = {
      ...this.state.users[user.discordId],
      ...user,
    };
    this.save();
    return this.state.users[user.discordId];
  }

  createSession(rawToken, discordId, now = Date.now()) {
    const tokenHash = digest(rawToken);
    this.state.sessions[tokenHash] = {
      discordId: String(discordId),
      createdAt: now,
      expiresAt: now + SESSION_TTL_MS,
    };
    this.save();
  }

  getUserForSession(rawToken, now = Date.now()) {
    if (!rawToken) return null;
    const tokenHash = digest(rawToken);
    const session = this.state.sessions[tokenHash];
    if (!session) return null;
    if (Number(session.expiresAt) <= now) {
      delete this.state.sessions[tokenHash];
      this.save();
      return null;
    }
    return this.getUser(session.discordId);
  }

  deleteSession(rawToken) {
    if (!rawToken) return;
    const tokenHash = digest(rawToken);
    if (this.state.sessions[tokenHash]) {
      delete this.state.sessions[tokenHash];
      this.save();
    }
  }
}

function authorizationUrl(config, state, verifier) {
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const url = new URL('https://discord.com/oauth2/authorize');
  url.searchParams.set('client_id', config.clientId);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('redirect_uri', config.redirectUri);
  url.searchParams.set('scope', 'identify email');
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', challenge);
  url.searchParams.set('code_challenge_method', 'S256');
  return url.toString();
}

function sendHtml(response, status, markup, headers = {}) {
  response.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
  response.end(markup);
}

function page(user, authReady, notice = '') {
  const noticeBlock = notice
    ? '<div class="notice" role="status">' + escapeHtml(notice) + '</div>'
    : '';
  const identity = user
    ? '<section class="account" aria-label="Connected Discord account"><div class="avatar">' +
      (user.avatarUrl ? '<img src="' + escapeHtml(user.avatarUrl) + '" alt="">' :
        escapeHtml(String(user.globalName || user.username || 'H').slice(0, 1).toUpperCase())) +
      '</div><div class="account-text"><strong>' + escapeHtml(user.globalName || user.username) +
      '</strong><span>@' + escapeHtml(user.username) + '</span></div></section>' +
      '<p class="signed-in">Your Discord account is linked to this member space.</p>' +
      '<form method="post" action="/auth/logout"><button class="secondary" type="submit">Sign out</button></form>'
    : authReady
      ? '<a class="discord-button" href="/auth/discord">' +
        '<svg class="discord-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
        '<path fill="currentColor" d="M20.317 4.3698a19.7913 19.7913 0 0 0-4.8851-1.5152.0741.0741 0 0 0-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8452-.2762-3.68-.2762-5.4868 0-.1636-.3932-.4067-.8742-.6177-1.2495a.077.077 0 0 0-.0785-.037 19.7363 19.7363 0 0 0-4.8852 1.515.0707.0707 0 0 0-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 0 0 .0312.0561 19.9 19.9 0 0 0 6.003 3.03.0782.0782 0 0 0 .0842-.0277c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 0 0-.0416-.1057 13.122 13.122 0 0 1-1.872-.8926.077.077 0 0 1-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 0 1 .0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 0 1 .0785.0095c.1201.0991.246.198.3728.2924a.077.077 0 0 1-.0067.1276c-.5982.35-1.22.6476-1.872.8917a.077.077 0 0 0-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 0 0 .0842.0287 19.876 19.876 0 0 0 6.0097-3.0304.077.077 0 0 0 .0312-.0551c.5004-5.177.838-9.6702-1.4128-13.6613a.061.061 0 0 0-.0312-.0277zM8.02 14.331c-1.1825 0-2.1569-1.0857-2.1569-2.419s.9555-2.419 2.1379-2.419c1.191 0 2.1664 1.0952 2.1474 2.419-.019 1.3333-.9555 2.419-2.1284 2.419zm7.952 0c-1.1825 0-2.1569-1.0857-2.1569-2.419s.9555-2.419 2.1379-2.419c1.191 0 2.1664 1.0952 2.1474 2.419-.019 1.3333-.9555 2.419-2.1284 2.419z"/>' +
        '</svg><span>Log In with Discord</span></a>' +
        '<p class="fine">Sign in with the Discord account approved for this server.</p>'
      : '<div class="notice config-notice">Discord sign-in is not configured yet. The web service is online, but private OAuth settings are still required.</div>';

  return '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<meta name="theme-color" content="#5865f2"><title>Log In · HSoCrack</title>' +
    '<style>' +
    ':root{color-scheme:dark;font-family:Inter,"gg sans",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#171923;color:#f2f3f5;font-synthesis:none;text-rendering:optimizeLegibility}' +
    '*{box-sizing:border-box}html{min-height:100%;background:#171923}body{min-height:100vh;min-height:100svh;margin:0;display:grid;place-items:center;padding:28px 18px;background-color:#171923;background-image:linear-gradient(180deg,rgba(12,14,24,.48),rgba(12,14,24,.68)),url("https://discord.com/assets/d8680b1c1576ecc8.svg");background-position:center;background-size:cover;background-repeat:no-repeat;background-attachment:fixed}' +
    '.shell{width:min(100%,440px)}.card{padding:42px 38px 34px;border:1px solid rgba(255,255,255,.09);border-radius:24px;background:rgba(24,26,36,.94);box-shadow:0 24px 90px rgba(0,0,0,.4);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px)}' +
    '.brand{display:flex;align-items:center;justify-content:center;gap:10px;margin-bottom:34px;color:#f2f3f5;font-size:14px;font-weight:750;letter-spacing:.02em}.brand-mark{width:30px;height:30px;display:grid;place-items:center;border-radius:10px;background:#5865f2;color:white;font-size:16px;font-weight:800}' +
    'h1{margin:0;text-align:center;font-size:28px;line-height:1.2;font-weight:750;letter-spacing:-.035em}.subtitle{max-width:315px;margin:12px auto 30px;color:#b5bac1;text-align:center;font-size:14px;line-height:1.65}' +
    '.discord-button,button{width:100%;min-height:54px;display:flex;align-items:center;justify-content:center;gap:12px;padding:0 20px;border:0;border-radius:9px;background:#5865f2;color:#fff;font:650 15px Inter,"gg sans",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;text-decoration:none;cursor:pointer;transition:background .16s ease,transform .16s ease,box-shadow .16s ease;box-shadow:0 7px 20px rgba(88,101,242,.2)}' +
    '.discord-button:hover,button:hover{background:#4752c4;box-shadow:0 10px 26px rgba(88,101,242,.28);transform:translateY(-1px)}.discord-button:focus-visible,button:focus-visible{outline:3px solid rgba(255,255,255,.9);outline-offset:3px}.discord-icon{width:23px;height:23px;flex:0 0 23px}' +
    '.fine{margin:18px 0 0;color:#949ba4;text-align:center;font-size:12px;line-height:1.6}.notice{margin:0 0 18px;padding:12px 14px;border:1px solid rgba(250,166,26,.25);border-radius:10px;background:rgba(250,166,26,.08);color:#f0c674;font-size:13px;line-height:1.5}.config-notice{margin:0}' +
    '.account{display:flex;align-items:center;justify-content:center;gap:14px}.avatar{width:54px;height:54px;display:grid;place-items:center;overflow:hidden;border-radius:50%;background:#363a43;color:#fff;font-size:21px;font-weight:700}.avatar img{width:100%;height:100%;object-fit:cover}.account-text{display:grid;gap:5px}.account-text strong{font-size:16px}.account-text span{color:#b5bac1;font-size:13px}.signed-in{margin:20px 0 0;color:#b5bac1;text-align:center;font-size:13px;line-height:1.6}form{margin-top:24px}.secondary{background:#3b3f49;box-shadow:none}.secondary:hover{background:#4b505b;box-shadow:none}' +
    '.footnote{margin:20px 0 0;color:rgba(255,255,255,.78);text-align:center;font-size:12px;line-height:1.5;text-shadow:0 1px 8px rgba(0,0,0,.5)}' +
    '@media(max-width:480px){.card{padding:34px 24px 28px;border-radius:20px}h1{font-size:25px}.brand{margin-bottom:28px}}@media(prefers-reduced-motion:reduce){*,*::before,*::after{transition:none!important;scroll-behavior:auto!important}}' +
    '</style></head><body><main class="shell"><section class="card" aria-labelledby="login-title">' +
    '<div class="brand"><span class="brand-mark" aria-hidden="true">H</span><span>HSoCrack</span></div>' +
    noticeBlock +
    (user ? '' : '<h1 id="login-title">Welcome back</h1><p class="subtitle">Log in to continue to your HSoCrack member space.</p>') +
    identity +
    '</section><p class="footnote">Private access · Approved server members only</p></main></body></html>';
}

function parseAvatarUrl(user) {
  if (!user.avatar) return '';
  return 'https://cdn.discordapp.com/avatars/' + encodeURIComponent(user.id) + '/' +
    encodeURIComponent(user.avatar) + '.png?size=128';
}

async function discordFetch(url, options, fetchImpl) {
  const response = await fetchImpl(url, {
    ...options,
    signal: AbortSignal.timeout(12000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error('Discord API request failed with status ' + response.status + '.');
    error.status = response.status;
    throw error;
  }
  return data;
}

export function createWebServer({
  env = process.env,
  store = new WebStore(env.WEB_APP_DATA_FILE || './data/webapp.json'),
  fetchImpl = fetch,
  logger = console,
} = {}) {
  const config = authConfiguration(env);
  const failedAttempts = new Map();

  function isRateLimited(ip, now = Date.now()) {
    const entry = failedAttempts.get(ip);
    if (!entry) return false;
    if (entry.until <= now) {
      failedAttempts.delete(ip);
      return false;
    }
    return entry.count >= MAX_FAILED_LOGINS;
  }

  function recordFailedAttempt(ip, now = Date.now()) {
    const previous = failedAttempts.get(ip);
    const entry = !previous || previous.until <= now
      ? { count: 1, until: now + AUTH_WINDOW_MS }
      : { count: previous.count + 1, until: previous.until };
    failedAttempts.set(ip, entry);
  }

  function currentUser(request) {
    const cookies = parseCookies(request.headers.cookie);
    return store.getUserForSession(cookies[SESSION_COOKIE]);
  }

  function clearOAuthCookies() {
    return [clearCookie(STATE_COOKIE), clearCookie(VERIFIER_COOKIE)];
  }

  return createServer(async (request, response) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    response.setHeader('Strict-Transport-Security', 'max-age=31536000');
    response.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' https://cdn.discordapp.com https://discord.com; base-uri 'none'; frame-ancestors 'none'; form-action 'self' https://discord.com");
    let requestUrl;
    try {
      requestUrl = new URL(request.url || '/', 'http://localhost');
    } catch {
      response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Bad request');
      return;
    }
    const pathname = requestUrl.pathname;

    if (pathname === '/healthz') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('Method not allowed');
        return;
      }
      response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      response.end(request.method === 'HEAD' ? undefined : JSON.stringify({ ok: true, service: 'hsocrack-web' }));
      return;
    }

    const isRootOAuthCallback = pathname === '/' &&
      ['code', 'state', 'error'].some((key) => requestUrl.searchParams.has(key));

    if (pathname === '/' && !isRootOAuthCallback && (request.method === 'GET' || request.method === 'HEAD')) {
      const user = currentUser(request);
      const markup = page(user, config.ready);
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      response.end(request.method === 'HEAD' ? undefined : markup);
      return;
    }

    if (pathname === '/auth/discord' && request.method === 'GET') {
      const ip = request.socket.remoteAddress || 'unknown';
      if (!config.ready) {
        sendHtml(response, 503, page(null, false, 'Discord sign-in needs private OAuth and allowlist settings on the server.'));
        return;
      }
      if (isRateLimited(ip)) {
        sendHtml(response, 429, page(null, true, 'Too many unsuccessful sign-in attempts. Try again later.'), {
          'Retry-After': '900',
        });
        return;
      }
      const state = randomBytes(32).toString('hex');
      const verifier = randomBytes(48).toString('base64url');
      response.writeHead(302, {
        Location: authorizationUrl(config, state, verifier),
        'Cache-Control': 'no-store',
        'Set-Cookie': [
          cookie(STATE_COOKIE, state, 600),
          cookie(VERIFIER_COOKIE, verifier, 600),
        ],
      });
      response.end();
      return;
    }

    if ((pathname === '/auth/discord/callback' || isRootOAuthCallback) && request.method === 'GET') {
      const ip = request.socket.remoteAddress || 'unknown';
      const cookies = parseCookies(request.headers.cookie);
      const clearHeaders = { 'Set-Cookie': clearOAuthCookies(), 'Cache-Control': 'no-store' };
      if (!config.ready || isRateLimited(ip)) {
        sendHtml(response, config.ready ? 429 : 503,
          page(null, config.ready, config.ready ? 'Too many unsuccessful sign-in attempts. Try again later.' : 'Discord sign-in is not configured.'), clearHeaders);
        return;
      }

      const state = requestUrl.searchParams.get('state') || '';
      const code = requestUrl.searchParams.get('code') || '';
      const providerError = requestUrl.searchParams.get('error') || '';
      const expectedState = cookies[STATE_COOKIE] || '';
      const verifier = cookies[VERIFIER_COOKIE] || '';
      if (!state || !equalSecret(state, expectedState)) {
        recordFailedAttempt(ip);
        sendHtml(response, 400, page(null, config.ready, 'The Discord sign-in request expired or could not be verified. Start again.'), clearHeaders);
        return;
      }
      if (providerError) {
        sendHtml(response, 400, page(null, config.ready, 'Discord sign-in was cancelled or declined. You can try again.'), clearHeaders);
        return;
      }
      if (!code || !verifier) {
        recordFailedAttempt(ip);
        sendHtml(response, 400, page(null, config.ready, 'The Discord sign-in request expired or could not be verified. Start again.'), clearHeaders);
        return;
      }

      try {
        const tokenData = await discordFetch('https://discord.com/api/v10/oauth2/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: config.clientId,
            client_secret: config.clientSecret,
            grant_type: 'authorization_code',
            code,
            redirect_uri: config.redirectUri,
            code_verifier: verifier,
          }),
        }, fetchImpl);
        if (!tokenData.access_token) throw new Error('Discord did not return an access token.');

        const discordUser = await discordFetch('https://discord.com/api/v10/users/@me', {
          headers: { Authorization: 'Bearer ' + tokenData.access_token },
        }, fetchImpl);
        if (!/^\d{15,25}$/.test(String(discordUser.id || '')) || !discordUser.username || discordUser.bot) {
          throw new Error('Discord returned an incomplete or ineligible account profile.');
        }

        const existing = store.getUser(discordUser.id);
        const usernameAllowed = config.usernames.has(normalizeUsername(discordUser.username));
        if (!existing && !usernameAllowed) {
          recordFailedAttempt(ip);
          logger.warn('[web] Denied a Discord account that is not on the initial member allowlist.');
          sendHtml(response, 403, page(null, config.ready, 'This Discord account is not approved for the HSoCrack member space.'), clearHeaders);
          return;
        }

        const memberResponse = await fetchImpl(
          'https://discord.com/api/v10/guilds/' + encodeURIComponent(config.guildId) +
          '/members/' + encodeURIComponent(discordUser.id),
          {
            headers: { Authorization: 'Bot ' + config.botToken },
            signal: AbortSignal.timeout(12000),
          },
        );
        if (memberResponse.status === 404) {
          recordFailedAttempt(ip);
          sendHtml(response, 403, page(null, config.ready, 'You must still be a member of the configured Discord server to sign in.'), clearHeaders);
          return;
        }
        if (!memberResponse.ok) {
          throw new Error('Could not verify Discord server membership (HTTP ' + memberResponse.status + ').');
        }
        const guildMember = await memberResponse.json().catch(() => null);
        if (!guildMember || guildMember.pending === true) {
          recordFailedAttempt(ip);
          sendHtml(response, 403, page(null, config.ready, 'Complete the configured Discord server membership screening before signing in.'), clearHeaders);
          return;
        }

        const ownerUsername = normalizeUsername(env.WEB_OWNER_DISCORD_USERNAME);
        const isOwner = Boolean(existing?.isOwner || (ownerUsername && ownerUsername === normalizeUsername(discordUser.username)));
        const ownerOverride = isOwner ? String(env.WEB_OWNER_EMAIL_OVERRIDE || '').trim().toLowerCase() : '';
        const discordEmail = String(discordUser.email || '').trim().toLowerCase();
        const email = ownerOverride || discordEmail;
        const emailVerified = ownerOverride
          ? Boolean(existing?.email === ownerOverride && existing?.emailVerified)
          : Boolean(discordUser.verified && discordEmail);
        const user = {
          discordId: String(discordUser.id),
          username: String(discordUser.username),
          globalName: String(discordUser.global_name || discordUser.username),
          avatarUrl: parseAvatarUrl(discordUser),
          email,
          emailVerified,
          isOwner,
          linkedAt: existing?.linkedAt || Date.now(),
          lastLoginAt: Date.now(),
        };
        store.saveUser(user);

        const sessionToken = randomBytes(32).toString('base64url');
        store.createSession(sessionToken, user.discordId);
        response.writeHead(302, {
          Location: '/',
          'Cache-Control': 'no-store',
          'Set-Cookie': [
            cookie(SESSION_COOKIE, sessionToken, Math.floor(SESSION_TTL_MS / 1000)),
            ...clearOAuthCookies(),
          ],
        });
        response.end();
      } catch (error) {
        recordFailedAttempt(ip);
        logger.warn('[web] Discord sign-in failed: ' + String(error?.message || error).slice(0, 220));
        sendHtml(response, 502, page(null, config.ready, 'Discord sign-in could not be completed. Please try again.'), clearHeaders);
      }
      return;
    }

    if (pathname === '/auth/logout' && request.method === 'POST') {
      const origin = request.headers.origin;
      const host = request.headers.host;
      let sameOrigin = false;
      try { sameOrigin = Boolean(origin && host && new URL(origin).host === host); } catch { /* Reject malformed Origin. */ }
      if (!sameOrigin) {
        response.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end('Forbidden');
        return;
      }
      const cookies = parseCookies(request.headers.cookie);
      store.deleteSession(cookies[SESSION_COOKIE]);
      response.writeHead(303, {
        Location: '/',
        'Cache-Control': 'no-store',
        'Set-Cookie': clearCookie(SESSION_COOKIE),
      });
      response.end();
      return;
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Method not allowed');
      return;
    }
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    response.end(request.method === 'HEAD' ? undefined : 'Not found');
  });
}

export async function startWebServer({
  port = process.env.PORT || 3000,
  host = '0.0.0.0',
  ...options
} = {}) {
  const numericPort = Number(port);
  if (!Number.isInteger(numericPort) || numericPort < 0 || numericPort > 65535) {
    throw new Error('PORT must be an integer between 0 and 65535.');
  }
  if (typeof host !== 'string' || !host.trim()) {
    throw new Error('Web server host must be a non-empty address.');
  }

  const server = createWebServer(options);
  await new Promise((resolve, reject) => {
    const onError = (error) => {
      server.off('listening', onListening);
      reject(error);
    };
    const onListening = () => {
      server.off('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(numericPort, host);
  });

  const address = server.address();
  console.info('[web] Listening on ' + host + ':' + address.port + ' (PORT=' + address.port + ').');
  return server;
}
