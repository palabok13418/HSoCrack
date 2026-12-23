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
const DEFAULT_DISCORD_REDIRECT_URI = 'https://7df9da61.bots.kravn.org/';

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

function approvedGreetingNames(env) {
  const raw = String(env.WEB_APPROVED_GREETING_NAMES || '').trim();
  if (!raw) return new Map();

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('WEB_APPROVED_GREETING_NAMES must be a valid JSON object mapping Discord usernames to approved names.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('WEB_APPROVED_GREETING_NAMES must be a JSON object mapping Discord usernames to approved names.');
  }

  const names = new Map();
  for (const [username, value] of Object.entries(parsed)) {
    const key = normalizeUsername(username);
    const name = String(value ?? '').trim();
    if (!key || !name || name.length > 48) {
      throw new Error('Each WEB_APPROVED_GREETING_NAMES entry must have a Discord username and a non-empty name of at most 48 characters.');
    }
    names.set(key, name);
  }
  return names;
}

function authConfiguration(env) {
  const clientId = '1582977609359294616';
  const clientSecret = String(env.DISCORD_OAUTH_CLIENT_SECRET || '').trim();
  const redirectUri = DEFAULT_DISCORD_REDIRECT_URI;
  const guildId = String(env.DISCORD_GUILD_ID || '').trim();
  const botToken = String(env.DISCORD_TOKEN || '').trim();
  const usernames = allowedUsernames(env);
  const greetingNames = approvedGreetingNames(env);
  return {
    clientId, clientSecret, redirectUri, guildId, botToken, usernames, greetingNames,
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

function page(user) {
  const content = user
    ? '<section class="account" aria-label="Signed-in Discord account"><div class="avatar">' +
      (user.avatarUrl ? '<img src="' + escapeHtml(user.avatarUrl) + '" alt="">' :
        escapeHtml(String(user.globalName || user.username || 'H').slice(0, 1).toUpperCase())) +
      '</div><div class="account-text"><strong>' + escapeHtml(user.globalName || user.username) +
      '</strong><span>@' + escapeHtml(user.username || '') + '</span></div></section>' +
      '<form method="post" action="/auth/logout"><button class="secondary" type="submit">Sign out</button></form>'
    : '<a class="button discord-button" href="/auth/discord">' +
      '<svg class="discord-icon" viewBox="0 0 25 24" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M20.317 4.3698a19.7913 19.7913 0 0 0-4.8851-1.5152.0741.0741 0 0 0-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8452-.2762-3.68-.2762-5.4868 0-.1636-.3932-.4067-.8742-.6177-1.2495a.077.077 0 0 0-.0785-.037 19.7363 19.7363 0 0 0-4.8852 1.515.0707.0707 0 0 0-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 0 0 .0312.0561 19.9 19.9 0 0 0 6.003 3.03.0782.0782 0 0 0 .0842-.0277c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 0 0-.0416-.1057 13.122 13.122 0 0 1-1.872-.8926.077.077 0 0 1-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 0 1 .0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 0 1 .0785.0095c.1201.0991.246.198.3728.2924a.077.077 0 0 1-.0067.1276c-.5982.35-1.22.6476-1.872.8917a.077.077 0 0 0-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 0 0 .0842.0287 19.876 19.876 0 0 0 6.0097-3.0304.077.077 0 0 0 .0312-.0551c.5004-5.177.838-9.6702-1.4128-13.6613a.061.061 0 0 0-.0312-.0277zM8.02 14.331c-1.1825 0-2.1569-1.0857-2.1569-2.419s.9555-2.419 2.1379-2.419c1.191 0 2.1664 1.0952 2.1474 2.419-.019 1.3333-.9555 2.419-2.1284 2.419zm7.952 0c-1.1825 0-2.1569-1.0857-2.1569-2.419s.9555-2.419 2.1379-2.419c1.191 0 2.1664 1.0952 2.1474 2.419-.019 1.3333-.9555 2.419-2.1284 2.419z"/>' +
      '</svg><span>Log In with Discord</span></a>';

  return '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<meta name="theme-color" content="#101014"><title>Discord Sign In</title>' +
    '<style>' +
    ':root{color-scheme:dark;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#101014;color:#f5f5f7}' +
    '*{box-sizing:border-box}html,body{width:100%;height:100%;margin:0;overflow:hidden}body{height:100vh;height:100dvh;min-height:0;display:grid;place-items:center;padding:0;background-color:#101014;background-image:url("/assets/web/d8680b1c1576ecc8.svg");background-position:center;background-size:cover;background-repeat:no-repeat;background-attachment:fixed}' +
    'main{width:100%;height:100%;min-height:0;display:grid;place-items:center;padding:0}' +
    '.button,button{display:inline-flex;align-items:center;justify-content:center;gap:12px;min-height:50px;padding:0 20px;border:0;border-radius:13px;color:#fff;font:600 14px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;text-decoration:none;cursor:pointer}' +
    '.button.discord-button{position:relative;width:240px;padding:0 48px;background:#5865f2}.button.discord-button:hover{background:#4752c4}.discord-icon{position:absolute;left:17px;top:50%;display:block;width:24px;height:24px;min-width:24px;flex:0 0 24px;overflow:visible;transform:translateY(-50%)}' +
    '.secondary{background:rgba(255,255,255,.12)}.secondary:hover{background:rgba(255,255,255,.2)}' +
    '.account{display:flex;align-items:center;gap:14px}.avatar{width:48px;height:48px;display:grid;place-items:center;overflow:hidden;border-radius:50%;background:#34343d;color:white;font-size:20px;font-weight:700}.avatar img{width:100%;height:100%;object-fit:cover}.account-text{display:grid;gap:5px}.account-text strong{font-size:15px}.account-text span{color:#aaaab4;font-size:12px}form{margin:18px 0 0}' +
    '</style></head><body><main>' + content + '</main></body></html>';
}

function stocktonGreeting(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const hour = Number(parts.find((part) => part.type === 'hour')?.value || 0);
  if (hour >= 5 && hour < 12) return 'Good Morning';
  if (hour >= 12 && hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

function dashboardPage(user, appIconUrl = '', approvedName = 'Member') {
  const displayName = escapeHtml(user.globalName || user.username || 'Member');
  const greetingName = escapeHtml(approvedName || 'Member');
  const username = escapeHtml(user.username || '');
  const appIconMarkup = appIconUrl
    ? '<img src="' + escapeHtml(appIconUrl) + '" alt="HSoCrack app icon">'
    : '<span aria-hidden="true">HS</span>';
  const styles = '<style>' +
    ':root{color-scheme:dark;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#0b1220;color:#f5f7fb}' +
    '*{box-sizing:border-box}html,body{width:100%;height:100%;margin:0;overflow:hidden}body.dashboard-page{min-height:100dvh;background:#0e1729}' +
    '#heatwave-canvas{position:fixed;inset:0;z-index:0;display:block;width:100%;height:100%;pointer-events:none}' +
    '.dashboard-shell{position:relative;z-index:1;width:min(1440px,100%);height:100dvh;margin:0 auto;padding:clamp(16px,3vw,42px);display:flex;flex-direction:column}' +
    '.dashboard-topbar{position:relative;height:76px;flex:0 0 76px;display:flex;align-items:center;justify-content:space-between;gap:20px;padding:0 16px 0 19px;border:1px solid rgba(235,244,255,.2);border-radius:25px;background:linear-gradient(135deg,rgba(255,255,255,.14),rgba(255,255,255,.045) 45%,rgba(255,255,255,.085));backdrop-filter:blur(30px) saturate(175%);-webkit-backdrop-filter:blur(30px) saturate(175%);box-shadow:0 20px 65px rgba(0,0,0,.2),inset 0 1px 0 rgba(255,255,255,.24),inset 0 -1px 0 rgba(255,255,255,.06);isolation:isolate}' +
    '.dashboard-topbar:before{content:"";position:absolute;inset:1px;border-radius:inherit;pointer-events:none;background:linear-gradient(112deg,rgba(255,255,255,.16),transparent 25%,transparent 72%,rgba(255,255,255,.08));opacity:.7;z-index:-1}' +
    '.dashboard-brand{display:flex;align-items:center;gap:13px;min-width:0;color:#f8faff;font-size:15px;font-weight:700;letter-spacing:.025em;text-shadow:0 1px 12px rgba(0,0,0,.18)}' +
    '.dashboard-app-icon{width:43px;height:43px;flex:0 0 43px;display:grid;place-items:center;overflow:hidden;border:1px solid rgba(255,255,255,.28);border-radius:14px;background:rgba(255,255,255,.12);box-shadow:0 5px 22px rgba(0,0,0,.2),inset 0 1px 0 rgba(255,255,255,.25);color:#fff;font-size:13px;font-weight:800}.dashboard-app-icon img{width:100%;height:100%;object-fit:cover}' +
    '.dashboard-account{position:relative;z-index:3;width:50px;height:50px;flex:0 0 50px;border:1px solid rgba(255,255,255,.27);border-radius:19px;overflow:hidden;background:linear-gradient(145deg,rgba(255,255,255,.21),rgba(255,255,255,.065));backdrop-filter:blur(26px) saturate(180%);-webkit-backdrop-filter:blur(26px) saturate(180%);box-shadow:0 12px 34px rgba(0,0,0,.22),inset 0 1px 0 rgba(255,255,255,.34),inset 0 -1px 0 rgba(255,255,255,.08);transition:width .58s cubic-bezier(.2,.8,.2,1),height .58s cubic-bezier(.2,.8,.2,1),border-radius .58s cubic-bezier(.2,.8,.2,1),background .35s ease}' +
    '.dashboard-account:before{content:"";position:absolute;inset:0;pointer-events:none;border-radius:inherit;background:linear-gradient(135deg,rgba(255,255,255,.23),transparent 34%,transparent 74%,rgba(255,255,255,.12));opacity:.75}' +
    '.dashboard-account.is-open{align-self:flex-start;margin-top:8px;width:min(310px,calc(100vw - 42px));height:150px;flex-basis:min(310px,calc(100vw - 42px));border-radius:27px;overflow:hidden;background:linear-gradient(140deg,rgba(245,249,255,.2),rgba(206,224,255,.075) 46%,rgba(255,255,255,.12));box-shadow:0 22px 65px rgba(0,0,0,.28),inset 0 1px 0 rgba(255,255,255,.38),inset 0 -1px 0 rgba(255,255,255,.12)}' +
    '.dashboard-account-trigger{position:absolute;top:5px;right:5px;width:38px;height:38px;padding:0;display:grid;place-items:center;border:1px solid rgba(255,255,255,.26);border-radius:14px;background:rgba(255,255,255,.12);color:#fff;cursor:pointer;transition:top .58s cubic-bezier(.2,.8,.2,1),right .58s cubic-bezier(.2,.8,.2,1),transform .58s cubic-bezier(.2,.8,.2,1),border-radius .3s ease;z-index:2}' +
    '.dashboard-account-trigger:hover{background:rgba(255,255,255,.2)}.dashboard-account-trigger:focus-visible,.dashboard-logout:focus-visible{outline:2px solid rgba(255,255,255,.9);outline-offset:3px}.dashboard-account.is-open .dashboard-account-trigger{top:12px;right:12px;transform:none;border-radius:50%}' +
    '.dashboard-account-avatar{width:100%;height:100%;display:block;overflow:hidden;border-radius:inherit;object-fit:cover}.dashboard-account-avatar-fallback{display:grid;place-items:center;width:100%;height:100%;font-size:14px;font-weight:750}' +
    '.dashboard-account-details{position:absolute;left:20px;right:62px;top:20px;opacity:0;transform:translateY(9px) scale(.985);transform-origin:top left;transition:opacity .28s ease .06s,transform .5s cubic-bezier(.2,.8,.2,1);pointer-events:none}' +
    '.dashboard-account.is-open .dashboard-account-details{opacity:1;transform:translateY(0) scale(1);pointer-events:auto}' +
    '.dashboard-account-name{display:block;max-width:200px;overflow:hidden;color:#fff;font-size:15px;font-weight:700;letter-spacing:-.01em;text-overflow:ellipsis;white-space:nowrap;text-shadow:0 1px 12px rgba(0,0,0,.18)}.dashboard-account-username{display:block;margin-top:5px;color:rgba(242,247,255,.7);font-size:12px}' +
    '.dashboard-logout-form{margin:15px 0 0}.dashboard-logout{min-height:34px;padding:0 13px;border:1px solid rgba(255,255,255,.2);border-radius:11px;background:rgba(255,255,255,.12);color:#fff;font:600 11px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;cursor:pointer;backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);box-shadow:inset 0 1px 0 rgba(255,255,255,.14);transition:background .2s ease,transform .2s ease}.dashboard-logout:hover{background:rgba(255,255,255,.22);transform:translateY(-1px)}' +
    '.dashboard-main{width:100%;max-width:1160px;margin:0 auto;padding-top:clamp(76px,13vh,145px)}.dashboard-heading{margin:0}.dashboard-heading h1{max-width:100%;margin:0;color:#fff;font-size:clamp(34px,5.3vw,62px);font-weight:650;letter-spacing:-.05em;line-height:1.08;text-wrap:balance;text-shadow:0 4px 30px rgba(0,0,0,.22)}' +
    'body.dashboard-page.heatwave-fallback{background:radial-gradient(ellipse at 50% 100%,#1d3557 0,transparent 58%),#0b1220}' +
    '@media(max-width:680px){.dashboard-shell{padding:12px}.dashboard-topbar{height:66px;flex-basis:66px;padding:0 11px 0 13px;border-radius:21px}.dashboard-app-icon{width:39px;height:39px;flex-basis:39px;border-radius:12px}.dashboard-brand{gap:10px;font-size:14px}.dashboard-account{width:46px;height:46px;flex-basis:46px;border-radius:17px}.dashboard-account.is-open{width:min(290px,calc(100vw - 36px));height:145px;flex-basis:min(290px,calc(100vw - 36px));border-radius:24px}.dashboard-main{padding-top:clamp(58px,11vh,92px)}.dashboard-heading h1{font-size:clamp(32px,9vw,48px)}}' +
    '@media(prefers-reduced-motion:reduce){.dashboard-account,.dashboard-account-trigger,.dashboard-account-details,.dashboard-logout{transition:none!important}}' +
    '</style>';
  return '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<meta name="theme-color" content="#0e1729"><title>Dashboard — HSoCrack</title>' +
    styles + '</head><body class="dashboard-page">' +
    '<canvas id="heatwave-canvas" aria-hidden="true"></canvas>' +
    '<div class="dashboard-shell"><header class="dashboard-topbar">' +
    '<div class="dashboard-brand"><span class="dashboard-app-icon">' + appIconMarkup + '</span><span>HSoCrack</span></div>' +
    '<div class="dashboard-account" id="dashboard-account" data-open="false">' +
    '<button class="dashboard-account-trigger" id="dashboard-account-trigger" type="button" aria-label="Open Discord account menu" aria-expanded="false" aria-controls="dashboard-account-details">' +
    (user.avatarUrl ? '<img class="dashboard-account-avatar" src="' + escapeHtml(user.avatarUrl) + '" alt="">' :
      '<span class="dashboard-account-avatar dashboard-account-avatar-fallback">' + escapeHtml(String(user.username || 'U').slice(0, 1).toUpperCase()) + '</span>') +
    '</button>' +
    '<div class="dashboard-account-details" id="dashboard-account-details" aria-hidden="true">' +
    '<strong class="dashboard-account-name">' + displayName + '</strong>' +
    '<span class="dashboard-account-username">@' + username + '</span>' +
    '<form class="dashboard-logout-form" method="post" action="/auth/logout"><button class="dashboard-logout" type="submit">Log out</button></form>' +
    '</div></div></header><main class="dashboard-main">' +
    '<div class="dashboard-heading"><h1 id="dashboard-greeting" data-name="' + greetingName + '">' +
    escapeHtml(stocktonGreeting()) + ', ' + greetingName + '</h1></div>' +
    '</main></div><script type="module" src="/assets/web/heatwave.js"></script></body></html>';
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
  const loginBackgroundFile = path.resolve(String(env.WEB_LOGIN_BACKGROUND_FILE ||
    path.join(process.cwd(), 'assets', 'web', 'd8680b1c1576ecc8.svg')));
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

  let botAvatarCache = { url: '', fetchedAt: 0, pending: null };

  async function getBotAvatarUrl() {
    if (!config.botToken) return '';
    if (Date.now() - botAvatarCache.fetchedAt < 60 * 60 * 1000) return botAvatarCache.url;
    if (botAvatarCache.pending) return botAvatarCache.pending;
    botAvatarCache.pending = (async () => {
      try {
        const application = await discordFetch('https://discord.com/api/v10/applications/@me', {
          headers: { Authorization: 'Bot ' + config.botToken },
        }, fetchImpl);
        if (String(application.id || '') !== config.clientId) {
          throw new Error('The configured Discord bot token belongs to a different application.');
        }
        const iconFormat = String(application.icon || '').startsWith('a_') ? 'gif' : 'png';
        const url = application.id && application.icon
          ? 'https://cdn.discordapp.com/app-icons/' + encodeURIComponent(application.id) + '/' +
            encodeURIComponent(application.icon) + '.' + iconFormat + '?size=128'
          : '';
        botAvatarCache = { url, fetchedAt: Date.now(), pending: null };
        return url;
      } catch (error) {
        logger.warn('[web] Could not load the HSoCrack Discord app icon: ' + String(error?.message || error).slice(0, 160));
        botAvatarCache = { url: '', fetchedAt: Date.now(), pending: null };
        return '';
      }
    })();
    return botAvatarCache.pending;
  }

  return createServer(async (request, response) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    response.setHeader('Strict-Transport-Security', 'max-age=31536000');
    response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self' https://cdn.discordapp.com https://discord.com; base-uri 'none'; frame-ancestors 'none'; form-action 'self' https://discord.com");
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

    if (pathname === '/assets/web/d8680b1c1576ecc8.svg' && (request.method === 'GET' || request.method === 'HEAD')) {
      try {
        const stats = fs.statSync(loginBackgroundFile);
        if (!stats.isFile()) throw new Error('Login background is not a file.');
        response.writeHead(200, {
          'Content-Type': 'image/svg+xml; charset=utf-8',
          'Content-Length': stats.size,
          'Cache-Control': 'public, max-age=3600',
        });
        if (request.method === 'HEAD') {
          response.end();
          return;
        }
        const stream = fs.createReadStream(loginBackgroundFile);
        stream.on('error', (error) => {
          logger.warn('[web] Could not read the login background: ' + String(error?.message || error).slice(0, 160));
          if (!response.headersSent) response.writeHead(404);
          response.end();
        });
        stream.pipe(response);
      } catch {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(request.method === 'HEAD' ? undefined : 'Login background not found');
      }
      return;
    }

    if (pathname === '/assets/web/heatwave.js' && (request.method === 'GET' || request.method === 'HEAD')) {
      const heatwaveScriptFile = path.resolve(process.cwd(), 'assets', 'web', 'heatwave.js');
      try {
        const stats = fs.statSync(heatwaveScriptFile);
        if (!stats.isFile()) throw new Error('Heatwave script is not a file.');
        response.writeHead(200, {
          'Content-Type': 'text/javascript; charset=utf-8',
          'Content-Length': stats.size,
          'Cache-Control': 'public, max-age=300',
        });
        if (request.method === 'HEAD') {
          response.end();
          return;
        }
        const stream = fs.createReadStream(heatwaveScriptFile);
        stream.on('error', (error) => {
          logger.warn('[web] Could not read the Heatwave script: ' + String(error?.message || error).slice(0, 160));
          if (!response.headersSent) response.writeHead(404);
          response.end();
        });
        stream.pipe(response);
      } catch {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(request.method === 'HEAD' ? undefined : 'Heatwave script not found');
      }
      return;
    }

    if (pathname === '/assets/web/heatwave.js' && request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Method not allowed');
      return;
    }

    if (pathname === '/assets/web/d8680b1c1576ecc8.svg' && request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Method not allowed');
      return;
    }

    const isRootOAuthCallback = pathname === '/' &&
      ['code', 'state', 'error'].some((key) => requestUrl.searchParams.has(key));

    if (pathname === '/' && !isRootOAuthCallback && (request.method === 'GET' || request.method === 'HEAD')) {
      const user = currentUser(request);
      const appIconUrl = user ? await getBotAvatarUrl() : '';
      const approvedName = user
        ? config.greetingNames.get(normalizeUsername(user.username)) || 'Member'
        : 'Member';
      const markup = user ? dashboardPage(user, appIconUrl, approvedName) : page(null, config.ready);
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

    if (pathname === '/auth/logout' && (request.method === 'GET' || request.method === 'POST')) {
      if (request.method === 'POST') {
        const origin = request.headers.origin;
        let sameOrigin = false;
        try {
          sameOrigin = Boolean(origin &&
            new URL(origin).origin === new URL(DEFAULT_DISCORD_REDIRECT_URI).origin);
        } catch { /* Reject malformed or untrusted Origin headers. */ }
        if (!sameOrigin) {
          response.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
          response.end('Forbidden');
          return;
        }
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
