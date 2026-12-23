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
  const redirectUri = String(env.WEB_DISCORD_REDIRECT_URI || '').trim();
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
    ? '<section class="account"><div class="avatar">' +
      (user.avatarUrl ? '<img src="' + escapeHtml(user.avatarUrl) + '" alt="">' :
        escapeHtml(String(user.globalName || user.username || 'H').slice(0, 1).toUpperCase())) +
      '</div><div class="account-text"><strong>' + escapeHtml(user.globalName || user.username) +
      '</strong><span>@' + escapeHtml(user.username) + '</span></div></section>' +
      '<p class="signed-in">Discord account linked. This private member space is ready for the next features.</p>' +
      '<form method="post" action="/auth/logout"><button class="secondary" type="submit">Sign out</button></form>'
    : authReady
      ? '<a class="button" href="/auth/discord">Continue with Discord <span aria-hidden="true">↗</span></a>' +
        '<p class="fine">Access is limited to the approved members of this server.</p>'
      : '<div class="notice">Discord sign-in is not configured yet. The web service itself is online.</div>';

  return '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<meta name="theme-color" content="#101014"><title>HSoCrack — Member Space</title>' +
    '<style>' +
    ':root{color-scheme:dark;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#101014;color:#f5f5f7}' +
    '*{box-sizing:border-box}body{min-height:100vh;margin:0;display:grid;place-items:center;padding:26px;background:radial-gradient(ellipse at 50% 0%,rgba(253,63,87,.17),transparent 48%),#101014}' +
    'main{width:min(100%,690px)}.top{display:flex;align-items:center;gap:12px;margin-bottom:52px;color:#b8b8c0;font-size:13px;letter-spacing:.08em;text-transform:uppercase}' +
    '.mark{width:36px;height:36px;display:grid;place-items:center;border-radius:12px;color:white;background:linear-gradient(145deg,#ff526b,#d92349);font-weight:800;box-shadow:0 8px 30px rgba(253,63,87,.2)}' +
    '.eyebrow{color:#ff7185;font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase}h1{max-width:620px;margin:16px 0;font-size:clamp(42px,8vw,66px);line-height:.99;letter-spacing:-.065em;font-weight:720}' +
    '.lead{max-width:530px;color:#aaaab4;font-size:16px;line-height:1.7}.panel{margin-top:34px;padding:22px;border:1px solid rgba(255,255,255,.1);border-radius:20px;background:rgba(255,255,255,.045);box-shadow:0 20px 80px rgba(0,0,0,.18)}' +
    '.button,button{display:inline-flex;align-items:center;justify-content:center;gap:12px;min-height:48px;padding:0 18px;border:0;border-radius:13px;background:#fd3f57;color:#fff;font:600 14px inherit;text-decoration:none;cursor:pointer}.button:hover,button:hover{background:#ff536a}' +
    '.secondary{background:rgba(255,255,255,.1)}.secondary:hover{background:rgba(255,255,255,.16)}.fine,.signed-in{margin:14px 0 0;color:#92929d;font-size:12px;line-height:1.6}' +
    '.account{display:flex;align-items:center;gap:14px}.avatar{width:52px;height:52px;display:grid;place-items:center;overflow:hidden;border-radius:50%;background:#34343d;color:white;font-size:21px;font-weight:700}.avatar img{width:100%;height:100%;object-fit:cover}.account-text{display:grid;gap:5px}.account-text strong{font-size:16px}.account-text span{color:#92929d;font-size:13px}' +
    '.notice{margin-top:15px;padding:13px 15px;border:1px solid rgba(255,255,255,.1);border-radius:12px;color:#c5c5cc;font-size:13px;line-height:1.5}.notice:first-child{margin-top:0}.features{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:30px}.feature{min-height:105px;padding:16px;border:1px solid rgba(255,255,255,.08);border-radius:15px;background:rgba(255,255,255,.025)}.feature strong{display:block;margin-bottom:8px;font-size:13px}.feature span{color:#92929d;font-size:11px;line-height:1.55}.bottom{display:flex;align-items:center;gap:9px;margin-top:25px;color:#85858f;font-size:12px}.dot{width:7px;height:7px;border-radius:50%;background:#55d69e;box-shadow:0 0 12px rgba(85,214,158,.55)}form{margin-top:18px}@media(max-width:580px){body{padding:22px}.top{margin-bottom:40px}.features{grid-template-columns:1fr}.feature{min-height:auto}}' +
    '</style></head><body><main><div class="top"><div class="mark">H</div><span>HSoCrack · Member Space</span></div>' +
    '<div class="eyebrow">A private space for the server</div><h1>Your people.<br>One shared space.</h1>' +
    '<p class="lead">A private place for approved HSoCrack members to connect, message each other, and make their profiles their own.</p>' +
    '<div class="panel">' + noticeBlock + identity + '</div>' +
    '<section class="features" aria-label="Member space features">' +
    '<div class="feature"><strong>Private messaging</strong><span>Conversations within the approved group.</span></div>' +
    '<div class="feature"><strong>Personal profiles</strong><span>Your own account and profile presentation.</span></div>' +
    '<div class="feature"><strong>Secure access</strong><span>Discord linking, email sign-in, and passkeys.</span></div>' +
    '</section><div class="bottom"><span class="dot" aria-hidden="true"></span><span>Web service online</span></div></main></body></html>';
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
    response.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' https://cdn.discordapp.com; base-uri 'none'; frame-ancestors 'none'; form-action 'self' https://discord.com");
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

    if (pathname === '/' && (request.method === 'GET' || request.method === 'HEAD')) {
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

    if (pathname === '/auth/discord/callback' && request.method === 'GET') {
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
      const expectedState = cookies[STATE_COOKIE] || '';
      const verifier = cookies[VERIFIER_COOKIE] || '';
      if (!state || !code || !verifier || !equalSecret(state, expectedState)) {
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
