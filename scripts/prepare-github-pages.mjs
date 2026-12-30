import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { page, dashboardPage } from '../src/web/server.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, '_site');
const apiOrigin = String(process.env.HSO_API_ORIGIN || 'https://hsocrack.vercel.app').replace(/\/$/, '');
const apiFallbackOrigins = [...new Set(String(
  process.env.HSO_API_FALLBACK_ORIGINS ?? ''
).split(',').map((value) => value.trim().replace(/\/$/, '')).filter(Boolean))];
const frontendCommitSha = String(process.env.HSO_FRONTEND_COMMIT_SHA || '').trim();
if (frontendCommitSha && !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(frontendCommitSha)) {
  throw new Error('HSO_FRONTEND_COMMIT_SHA must be a 40- or 64-character Git commit SHA.');
}
const basePathRaw = String(process.env.PAGES_BASE_PATH || '/HSoCrack').trim();
const basePath = basePathRaw === '/' ? '' : '/' + basePathRaw.replace(/^\/+|\/+$/g, '');
if (!/^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(apiOrigin)) {
  throw new Error('HSO_API_ORIGIN must be an HTTPS origin, without a path.');
}
for (const origin of apiFallbackOrigins) {
  let parsed;
  try { parsed = new URL(origin); } catch {
    throw new Error('HSO_API_FALLBACK_ORIGINS must contain valid HTTPS origins.');
  }
  if (parsed.protocol !== 'https:' || parsed.origin !== origin || parsed.username || parsed.password ||
      parsed.pathname !== '/' || parsed.search || parsed.hash) {
    throw new Error('HSO_API_FALLBACK_ORIGINS must contain HTTPS origins only, without paths or credentials.');
  }
}
if (apiFallbackOrigins.includes(apiOrigin)) {
  throw new Error('HSO_API_FALLBACK_ORIGINS must not repeat HSO_API_ORIGIN.');
}
if (basePath && !/^\/[A-Za-z0-9._~-]+(?:\/[A-Za-z0-9._~-]+)*$/.test(basePath)) {
  throw new Error('PAGES_BASE_PATH must be a URL path such as /HSoCrack.');
}

fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });
const wallpaperPreviewBuild = spawnSync(process.execPath, [
  path.join(root, 'scripts', 'prepare-wallpaper-thumbnails.mjs'),
], { cwd: root, stdio: 'inherit' });
if (wallpaperPreviewBuild.error || wallpaperPreviewBuild.status !== 0) {
  throw new Error('Could not prepare the full-frame wallpaper gallery previews.');
}

function copyTree(source, destination) {
  if (!fs.existsSync(source)) throw new Error('Missing required frontend assets: ' + source);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.cpSync(source, destination, { recursive: true });
}

function addBasePath(markup) {
  return markup
    .replaceAll('"/assets/', '"' + basePath + '/assets/')
    .replaceAll("'/assets/", "'" + basePath + '/assets/')
    .replaceAll('(/assets/', '(' + basePath + '/assets/')
    .replaceAll('"/icons/', '"' + basePath + '/icons/')
    .replaceAll("'/icons/", "'" + basePath + '/icons/')
    .replaceAll('(/icons/', '(' + basePath + '/icons/');
}

function transformAssetFiles(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      transformAssetFiles(absolute);
      continue;
    }
    if (!/\.(?:js|css|html|svg|json|md|txt)$/i.test(entry.name)) continue;
    let content = fs.readFileSync(absolute, 'utf8');
    content = addBasePath(content);
    if (entry.name === 'pages-bridge.js') content = content
      .replaceAll('__HSO_API_ORIGIN__', apiOrigin)
      .replaceAll('__HSO_API_FALLBACK_ORIGINS__', apiFallbackOrigins.join(','))
      .replaceAll('__HSO_FRONTEND_COMMIT_SHA__', frontendCommitSha);
    fs.writeFileSync(absolute, content, 'utf8');
  }
}

copyTree(path.join(root, 'assets', 'web'), path.join(output, 'assets', 'web'));
copyTree(path.join(root, 'assets', 'activity'), path.join(output, 'assets', 'activity'));
copyTree(path.join(root, 'games'), path.join(output, 'games'));
fs.mkdirSync(path.join(output, 'activity'), { recursive: true });

const loginMarkup = page(null, true, '')
  .replace('href="/auth/discord"', 'href="' + apiOrigin + '/auth/discord"')
  .replace('href="/favicon.svg', 'href="' + apiOrigin + '/favicon.svg');
const dashboardMarkup = dashboardPage({
  globalName: 'Loading member',
  username: 'loading',
  email: 'loading@hso.invalid',
  emailVerified: false,
  avatarUrl: '',
}, '', 'Member', { connected: false })
  .replace('href="/favicon.svg', 'href="' + apiOrigin + '/favicon.svg')
  .replace('src="/assets/web/jupiter-icon"', '');

const injectHead = (markup) => markup.replace('</head>',
  '<script src="' + basePath + '/assets/web/pages-bridge.js?v=logout-endpoints-failover-20261229-r4"></script></head>');
const injectBootstrap = (markup) => markup.replace('</body>',
  '<script src="' + basePath + '/assets/web/pages-bootstrap.js?v=logout-forms-routing-20261229-r2"></script></body>');

fs.writeFileSync(path.join(output, 'index.html'),
  injectBootstrap(injectHead(addBasePath(loginMarkup))), 'utf8');
fs.writeFileSync(path.join(output, 'dashboard.html'),
  injectBootstrap(injectHead(addBasePath(dashboardMarkup)
    .replaceAll('action="/auth/logout-all"', 'action="' + apiOrigin + '/auth/logout-all"')
    .replaceAll('action="/auth/logout"', 'action="' + apiOrigin + '/auth/logout"'))), 'utf8');

let activityMarkup = fs.readFileSync(path.join(root, 'assets', 'activity', 'index.html'), 'utf8');
activityMarkup = addBasePath(activityMarkup);
activityMarkup = injectHead(activityMarkup);
fs.writeFileSync(path.join(output, 'activity', 'index.html'), activityMarkup, 'utf8');
fs.writeFileSync(path.join(output, '.nojekyll'), '', 'utf8');

transformAssetFiles(path.join(output, 'assets'));

console.log('[pages] Generated static login, dashboard shell, and Activity pages.');
console.log('[pages] API primary: ' + apiOrigin);
console.log('[pages] API fallback origins: ' + apiFallbackOrigins.join(', '));
console.log('[pages] Published under path: ' + (basePath || '/'));
