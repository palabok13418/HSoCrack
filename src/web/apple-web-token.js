const JWT_RE = /eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g;
const HOME = 'https://music.apple.com/us/browse';
const ORIGIN = 'https://music.apple.com';
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0 Safari/537.36';
const CACHE_MS = 30 * 60 * 1000;
let cached = null;
let pending = null;

function decodePart(value) {
  try {
    const normalized = String(value || '').replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4);
    return JSON.parse(Buffer.from(padded, 'base64').toString('utf8'));
  } catch { return null; }
}

function tokenMeta(token) {
  const parts = String(token || '').split('.');
  const header = decodePart(parts[0]);
  const payload = decodePart(parts[1]);
  return { header, payload, validTime: Number(payload?.exp || 0) * 1000 > Date.now() + 30_000 };
}

async function fetchText(fetchImpl, url, timeoutMs = 12000) {
  const response = await fetchImpl(url, {
    method: 'GET',
    headers: { accept: 'text/html,application/javascript,text/javascript,*/*', 'user-agent': USER_AGENT },
    cache: 'no-store',
    redirect: 'follow',
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error('APPLE_WEB_TOKEN_HTTP_' + response.status);
  const text = await response.text();
  if (text.length > 12 * 1024 * 1024) throw new Error('APPLE_WEB_TOKEN_SOURCE_TOO_LARGE');
  return text;
}

function collectBundleUrls(html) {
  const urls = [];
  const patterns = [
    /<(?:script|link)[^>]+(?:src|href)=["']([^"']+\.js(?:\?[^"']*)?)["']/gi,
    /["'](\/assets\/[^"']+\.js(?:\?[^"']*)?)["']/gi,
  ];
  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(String(html || '')))) {
      try {
        const value = new URL(String(match[1] || ''), ORIGIN);
        if (value.origin === ORIGIN && value.pathname.startsWith('/assets/')) urls.push(value.href);
      } catch {}
    }
  }
  return [...new Set(urls)];
}

function chooseToken(text) {
  const source = String(text || '');
  const candidates = [];
  for (const token of new Set(source.match(JWT_RE) || [])) {
    const meta = tokenMeta(token);
    if (!meta.validTime || meta.header?.alg !== 'ES256') continue;
    const at = source.indexOf(token);
    const context = source.slice(Math.max(0, at - 900), Math.min(source.length, at + token.length + 900));
    let score = 1;
    if (/AMPWebPlay|webPlay|developerToken|mediaAPIToken|MusicKit/i.test(context)) score += 20;
    if (/music\.apple\.com|amp-api\.music\.apple\.com/i.test(context)) score += 8;
    if (meta.payload?.origin) score += 2;
    candidates.push({ token, score, exp: Number(meta.payload?.exp || 0) });
  }
  candidates.sort((a, b) => b.score - a.score || b.exp - a.exp);
  return candidates[0]?.token || '';
}

async function resolveUncached(fetchImpl) {
  const html = await fetchText(fetchImpl, HOME);
  const direct = chooseToken(html);
  if (direct) return direct;
  const bundles = collectBundleUrls(html).sort((a, b) => {
    const sa = /index|main/i.test(a) ? 0 : 1;
    const sb = /index|main/i.test(b) ? 0 : 1;
    return sa - sb;
  }).slice(0, 24);
  for (const url of bundles) {
    try {
      const token = chooseToken(await fetchText(fetchImpl, url));
      if (token) return token;
    } catch {}
  }
  throw new Error('APPLE_WEB_PLAYER_TOKEN_NOT_FOUND');
}

export async function getAppleWebPlayerToken(fetchImpl = fetch, { forceRefresh = false } = {}) {
  if (!forceRefresh && cached && cached.expiresAt > Date.now() + 30_000) return cached.token;
  if (pending) return pending;
  pending = (async () => {
    const token = await resolveUncached(fetchImpl);
    const meta = tokenMeta(token);
    cached = { token, expiresAt: Number(meta.payload?.exp || 0) * 1000 || Date.now() + CACHE_MS };
    return token;
  })().finally(() => { pending = null; });
  return pending;
}
