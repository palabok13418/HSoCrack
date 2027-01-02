import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { createWebServer, WebStore } from '../src/web/server.js';

test('Pages bootstrap keeps the circular Discord avatar image class so the frame decoration stays layered', () => {
  const bootstrap = fs.readFileSync(new URL('../assets/web/pages-bootstrap.js', import.meta.url), 'utf8');
  assert.match(bootstrap, /image\.className = 'discord-avatar-image dashboard-account-avatar';/);
  assert.doesNotMatch(bootstrap, /image\.className = 'dashboard-account-avatar';/);
  assert.match(bootstrap, /avatar\.replaceWith\(image\)/);
  assert.ok(bootstrap.includes("querySelectorAll('form.dashboard-logout-form')"));
  assert.ok(bootstrap.includes('/auth/logout-all'));
  const pagesBuildScript = fs.readFileSync(new URL('../scripts/prepare-github-pages.mjs', import.meta.url), 'utf8');
  assert.ok(pagesBuildScript.includes('action="/auth/logout-all"'));
  assert.ok(pagesBuildScript.includes('logout-forms-routing-20261229-r2'));
  const vercelConfig = JSON.parse(fs.readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.ok(vercelConfig.rewrites.some((route) => route.source === '/auth/logout' && route.destination === '/api/auth/logout'));
  assert.ok(vercelConfig.rewrites.some((route) => route.source === '/auth/logout-all' && route.destination === '/api/auth/logout-all'));
});

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return 'http://127.0.0.1:' + server.address().port;
}

test('shows the single-greeting dashboard and morphing account pill only after sign-in', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-dashboard-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const user = {
    discordId: '78901234567890123',
    username: 'dashboard-member',
    globalName: 'Dashboard Member',
    email: 'dashboard-member@example.com',
    emailVerified: false,
    avatarUrl: 'https://cdn.discordapp.com/avatars/78901234567890123/member-icon.png?size=128',
    discordAvatarDecorationAsset: 'a_dashboard_frame_asset',
  };
  const sessionToken = 'dashboard-test-session-token';
  store.saveUser(user);
  store.createSession(sessionToken, user.discordId);

  const fetchImpl = async (url, options = {}) => {
    assert.equal(String(url), 'https://discord.com/api/v10/applications/@me');
    assert.equal(options.headers.Authorization, 'Bot test-discord-token');
    return new Response(JSON.stringify({
      id: '1582977609359294616',
      name: 'HSoCrack',
      icon: 'hsocrack-app-icon-hash',
    }), { status: 200 });
  };

  const server = createWebServer({
    env: {
      DISCORD_TOKEN: 'test-discord-token',
      WEB_APPROVED_GREETING_NAMES: '{"dashboard-member":"Jordan"}',
    },
    store,
    fetchImpl,
  });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const signedOut = await fetch(baseUrl + '/');
  const signedOutMarkup = await signedOut.text();
  assert.match(signedOutMarkup, /<title>HSoCrack<\/title>/);
  assert.match(signedOutMarkup, /Discord sign-in is not configured yet/);
  assert.equal(signedOutMarkup.includes('href="/auth/discord"'), false);
  assert.doesNotMatch(signedOutMarkup, /heatwave-canvas|Dashboard Member/);

  const signedIn = await fetch(baseUrl + '/', {
    headers: { Cookie: '__Host-hso_session=' + sessionToken },
  });
  assert.equal(signedIn.status, 200);
  const dashboard = await signedIn.text();
  const styles = fs.readFileSync(new URL('../src/web/theme-styles.js', import.meta.url), 'utf8');
  assert.doesNotMatch(dashboard, /liquid-glass-ui\.js\?/);
  assert.match(dashboard, /backgrounds\.bundle\.js\?v=liquid-glass-visible-refraction-20261228-r4/);
  assert.match(dashboard, /data-hso-theme="liquid-glass"/);
  assert.equal((dashboard.match(/class="discord-avatar-decoration"/g) || []).length, 2);
  assert.equal((dashboard.match(/a_dashboard_frame_asset/g) || []).length, 2);
  assert.match(dashboard, /id="dashboard-account-avatar"/);
  assert.match(dashboard, /id="hso-account-discord-avatar"/);
  assert.match(dashboard, /Connect each service using your own account session/);
  assert.match(dashboard, /Connect your own Apple Music media session/);
  assert.match(dashboard, /Protected playback runs inside the browser media module/);
  assert.doesNotMatch(dashboard, /Apple Music developer credentials|signs short-lived developer tokens|OAuth app credentials are not configured on the server/);
  assert.match(dashboard, /account-discord-profile/);
  const liquidGlassAssets = [
    ['/assets/web/liquid-glass.js', /export function createGlass/],
    ['/assets/web/liquid-glass-components.js', /customElements/],
    ['/assets/web/liquid-glass-webgl-renderer.js', /createGlassRenderer/],
    ['/assets/web/liquid-glass-webgl.js', /LiquidGlass/],
    ['/assets/web/liquid-glass-ui.js', /LiquidGlass/],
  ];
  for (const [assetPath, contentPattern] of liquidGlassAssets) {
    const assetResponse = await fetch(baseUrl + assetPath);
    assert.equal(assetResponse.status, 200, assetPath);
    assert.match(assetResponse.headers.get('content-type') || '', /javascript/);
    assert.match(await assetResponse.text(), contentPattern, assetPath);
  }

  assert.match(dashboard, /<title>HSoCrack<\/title>/);
  assert.match(dashboard, /id="heatwave-canvas"/);
  assert.match(dashboard, /id="hso-background-root"/);
  assert.match(dashboard, /data-hso-background="heatwave"/);
  assert.match(dashboard, /<label class="customization-field customization-background-field">Background<select class="customization-control" id="hso-background-effect">/);
  assert.doesNotMatch(dashboard, /Background effect/);
  assert.match(dashboard, /body\.dashboard-page\[data-hso-theme\] \.hso-select-menu/);
  assert.match(dashboard, /body\.dashboard-page\[data-hso-theme\] \.wallpaper-modal/);
  assert.match(dashboard, /body\.dashboard-page\[data-hso-theme\] \.wallpaper-modal-close/);
  assert.match(dashboard, /\.hso-select-preview-stage/);
  assert.match(dashboard, /\.hso-select-option-sample/);
  assert.doesNotMatch(dashboard, /Choose a background|LIVE SCENE|Move through the list to see each real background in motion|A character-filled terminal look/);
  assert.match(dashboard, /id="hso-wallpaper-layer"/);
  assert.match(dashboard, /id="hso-wallpaper-open"/);
  assert.match(dashboard, /id="hso-wallpaper-overlay"/);
  assert.doesNotMatch(dashboard, /id="hso-wallpaper-count"|customization-wallpaper-count|32 wallpapers/);
  assert.match(dashboard, /wallpaper-modal\{[^}]*height:50dvh/);
  assert.match(dashboard, /dashboard-account-details\.hso-account-popover\{position:fixed/);
  assert.match(dashboard, /dashboard-account-details\.hso-account-popover\.is-open/);
  assert.ok(!dashboard.includes('backdrop-filter:blur(42px)'));
  assert.ok(!dashboard.includes('body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-details:after'));
  assert.ok(dashboard.includes('/assets/web/liquid-glass-system.css?v=liquid-glass-settings-redesign-20270102-r1'));
  for (const controlLabel of ['Add a passkey', 'Set up authenticator app', 'Save Jupiter connection', 'Open Jupiter Ed', 'Reset appearance']) {
    assert.ok(dashboard.includes(controlLabel), controlLabel + ' control label');
  }
  assert.doesNotMatch(dashboard, /<header class="account-modal-header"|class="account-modal-topline"|account-modal-header/);
  assert.match(dashboard, /<aside class="account-modal-sidebar"><h2 class="account-modal-title" id="manage-account-title">Account Center<\/h2><nav class="account-modal-nav"/);
  assert.doesNotMatch(dashboard, /account-center-signout/);
  assert.match(dashboard, /<a class="dashboard-brand" href="\/" aria-label="HSoCrack dashboard home">/);
  assert.match(dashboard, /@media\(max-width:680px\)[\s\S]*?\.dashboard-app-icon \{ display:none !important; \}/);
  assert.match(dashboard, /grid-template-columns:repeat\(3,minmax\(0,1fr\)\)!important/);
  assert.match(dashboard, /body\.dashboard-page\[data-hso-theme="frutiger-aero"\] \.account-modal-close,[\s\S]*?border: 0 !important/);
  assert.match(dashboard, /account-modal-title\{position:static/);
  assert.match(dashboard, /account-modal-body\{display:grid;grid-template-columns:minmax\(220px,\.95fr\) minmax\(0,3\.05fr\)[^}]*padding-top:0/);
  assert.doesNotMatch(dashboard, /account-modal-body\{[^}]*background:linear-gradient/);
  assert.match(dashboard, /wallpaper-grid\{[^}]*gap:20px;padding:60px 28px 28px/);
  assert.match(dashboard, /\.wallpaper-choice\{[^}]*display:block;width:100%;height:auto;min-width:0;min-height:0/);
  assert.match(dashboard, /\.wallpaper-choice img\{[^}]*position:absolute;inset:0[^}]*object-fit:contain/);
  assert.match(dashboard, /\.wallpaper-choice:hover img\{transform:none\}/);
  assert.match(dashboard, /wallpaper-modal\{[^}]*background:var\(--hso-theme-surface\)/);
  assert.ok(!dashboard.includes('body.dashboard-page[data-hso-theme="liquid-glass"] .wallpaper-modal{'));
  assert.ok(!dashboard.includes('body.dashboard-page[data-hso-theme="liquid-glass"] .wallpaper-modal-close{'));
  assert.doesNotMatch(dashboard, /<h3>Wallpapers<\/h3>|id="hso-wallpaper-total"|32 wallpapers|Background and typography|Each style changes/i);
  assert.doesNotMatch(dashboard, /customization-group-note/);
  assert.doesNotMatch(dashboard, /Your Discord identity and the sign-in security options available to this account\./);
  assert.match(dashboard, /account-panel\[data-account-panel="details"\]>\.account-section-heading\{font-size:23px\}/);
  assert.match(dashboard, /<h4>Looks<\/h4>/);
  assert.match(dashboard, /wallpaper-grid\{[^}]*scrollbar-width:none/);
  assert.match(dashboard, /account-modal,\.account-modal \*\{scrollbar-width:none/);
  assert.match(dashboard, /\.account-modal\.is-wallpaper-open\{filter:blur\(9px\)/);
  assert.match(dashboard, /account-color-picker-material-icons-20270102-r3/);
  const wallpaperAsset = await fetch(baseUrl + '/assets/web/wallpaper/acer_1.jpg');
  assert.equal(wallpaperAsset.status, 200);
  assert.match(wallpaperAsset.headers.get('content-type') || '', /image\/jpeg/);
  assert.ok((await wallpaperAsset.arrayBuffer()).byteLength > 0);
  const wallpaperAccountSource = fs.readFileSync(new URL('../assets/web/account.js', import.meta.url), 'utf8');
  assert.match(wallpaperAccountSource, /const WALLPAPER_FILES = Object\.freeze\(\[/);
  assert.match(wallpaperAccountSource, /populateWallpaperGallery/);
  assert.match(wallpaperAccountSource, /function ensureMaterialSymbols\(\)/);
  assert.ok(wallpaperAccountSource.includes('Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,400,0..1,-50..200&display=block'));
  assert.match(wallpaperAccountSource, /material-symbols-outlined/);
  assert.match(wallpaperAccountSource, /Material Symbols Outlined/);
  assert.match(wallpaperAccountSource, /hsoMaterialSymbols === 'ready'/);
  assert.match(wallpaperAccountSource, /keeping the local SVG icons visible/);
  assert.match(wallpaperAccountSource, /Sign006\.ico/);
  assert.match(wallpaperAccountSource, /User013\.ico/);
  assert.match(wallpaperAccountSource, /Sign001\.ico/);
  assert.match(wallpaperAccountSource, /fontFeatureSettings: '\"liga\"'/);
  assert.match(wallpaperAccountSource, /document\.fonts\.load/);
  assert.match(wallpaperAccountSource, /document\.body\.append\(avatarMenu\)/);
  assert.match(wallpaperAccountSource, /function positionAvatarMenu\(\)/);
  assert.match(wallpaperAccountSource, /avatarMenu\.classList\.toggle\('is-open', open\)/);
  assert.match(wallpaperAccountSource, /WALLPAPER_ASSET_PREFIX/);
  assert.match(wallpaperAccountSource, /WALLPAPER_PREVIEW_ASSET_PREFIX/);
  const wallpaperPreviewScript = fs.readFileSync(new URL('../scripts/prepare-wallpaper-thumbnails.mjs', import.meta.url), 'utf8');
  assert.match(wallpaperPreviewScript, /fit: 'inside'/);
  assert.doesNotMatch(wallpaperPreviewScript, /fit: 'cover'/);
  const pagesBuildScript = fs.readFileSync(new URL('../scripts/prepare-github-pages.mjs', import.meta.url), 'utf8');
  assert.match(pagesBuildScript, /prepare-wallpaper-thumbnails\.mjs/);
  assert.match(pagesBuildScript, /pages-bootstrap\.js\?v=logout-forms-routing-20261229-r2/);
  assert.match(wallpaperAccountSource, /WALLPAPER_OVERLAY_BACKGROUNDS = new Set\(\['antigravity', 'aero-shards'\]\)/);
  assert.match(wallpaperAccountSource, /image.fetchPriority = index < 4 \? 'high' : 'low'/);
  assert.match(wallpaperAccountSource, /image.dataset.originalFallback = 'true'/);
  assert.doesNotMatch(wallpaperAccountSource, /wallpaper-search|wallpaperSearch|Search wallpapers/i);
  assert.doesNotMatch(wallpaperAccountSource, /BACKGROUND_DESCRIPTIONS|hso-font-preview-specimen/);
  const serverSource = fs.readFileSync(new URL('../src/web/server.js', import.meta.url), 'utf8');
  assert.match(serverSource, /const wallpaperAssetPrefix = '\/assets\/web\/wallpaper\/'/);
  assert.match(serverSource, /const wallpaperPreviewAssetPrefix = '\/assets\/web\/wallpaper-previews\/'/);
  for (const background of ['heatwave', 'antigravity', 'aero-shards', 'crt-warp', 'gradient-waves', 'faulty-terminal', 'iridescence']) {
    assert.ok(dashboard.includes('value="' + background + '"'), background + ' background option');
  }
  const backgroundManager = fs.readFileSync(new URL('../src/web/backgrounds/manager.jsx', import.meta.url), 'utf8');
  assert.ok(backgroundManager.includes("iridescence: React.lazy(() => import('./Iridescence.jsx'))"));
  assert.ok(backgroundManager.includes("case 'iridescence':"));
  assert.ok(backgroundManager.includes("props = { color: colors[3], mouseReact: false, clickSwirl: false }"));
  const iridescenceSource = fs.readFileSync(new URL('../src/web/backgrounds/Iridescence.jsx', import.meta.url), 'utf8');
  assert.ok(iridescenceSource.includes('uniform sampler2D uField;'));
  assert.ok(iridescenceSource.includes('uniform vec4 uSwirls[6];'));
  assert.ok(iridescenceSource.includes('prefers-reduced-motion: reduce'));
  const iridescenceStyles = fs.readFileSync(new URL('../src/web/backgrounds/Iridescence.css', import.meta.url), 'utf8');
  assert.ok(iridescenceStyles.includes('.iridescence-canvas'));
  assert.match(dashboard, /backgrounds\.bundle\.css/);
  assert.match(dashboard, /backgrounds\.bundle\.js/);
  assert.match(dashboard, /overflow-y:auto;overscroll-behavior-y:contain;scrollbar-width:none/);
  assert.match(dashboard, /html::-webkit-scrollbar,body\.dashboard-page::-webkit-scrollbar/);
  assert.match(dashboard, /#heatwave-canvas\{position:fixed;inset:0;z-index:0;display:block;width:100%;height:100vh;height:100dvh;pointer-events:none\}/);
  assert.match(dashboard, /body\.dashboard-page\{[^}]*background-attachment:fixed/);
  assert.match(dashboard, /<h1 id="dashboard-greeting" data-name="Jordan">[^<]*Jordan\.<\/h1>/);
  assert.match(dashboard, /<strong id="dashboard-account-name" class="dashboard-account-name">Dashboard Member<\/strong>/);
  assert.match(dashboard, /@dashboard-member/);
  assert.match(dashboard, /id="manage-account-overlay" hidden/);
  const overlayStart = dashboard.indexOf('id="manage-account-overlay"');
  const overlayEnd = dashboard.indexOf('<script src=', overlayStart);
  const accountCenter = dashboard.slice(overlayStart, overlayEnd);
  for (const removedText of [
    'HSOCRACK · PERSONAL SPACE',
    'Your profile, sign-in security, and connected services.',
    'YOUR SETTINGS',
    'Your account data stays private to your account.',
    'Sign out all sessions',
    'Log out',
    'jupiter-edit',
    'Update login details',
    'Defaults to Edison High School in Stockton, California',
  ]) assert.equal(accountCenter.includes(removedText), false, removedText);
  assert.match(accountCenter, /id="jupiter-save"[^>]*>Save Jupiter connection/);
  assert.match(dashboard, /Account Details/);
  assert.match(dashboard, /Connections/);
  assert.match(dashboard, /Customization/);
  assert.match(dashboard, /id="account-tab-customization" data-account-tab="customization"/);
  assert.match(dashboard, /id="account-panel-customization" data-account-panel="customization"/);
  for (const theme of ['liquid-glass', 'material-3', 'frutiger-aero', 'dorfic', 'y2k', 'aqua', 'material-3-glass', 'fluent', 'neumorphism', 'minimal', 'cyberpunk', 'retro-terminal']) {
    assert.ok(dashboard.includes('data-hso-theme-choice="' + theme + '"'), theme);
  }
  for (const theme of ['material-3', 'frutiger-aero', 'dorfic', 'y2k', 'aqua', 'material-3-glass', 'fluent', 'neumorphism', 'minimal', 'cyberpunk', 'retro-terminal']) {
    assert.ok(dashboard.includes('body.dashboard-page[data-hso-theme="' + theme + '"]'), theme + ' inline design system');
  }
  assert.ok(dashboard.includes('/assets/web/liquid-glass-system.css?v=liquid-glass-settings-redesign-20270102-r1'));
  assert.ok(!dashboard.includes('body.dashboard-page[data-hso-theme="liquid-glass"]'));
  assert.match(dashboard, /Refractive glass surfaces, live optics and layered depth/);
  assert.match(dashboard, /Mica foundations, transient acrylic, quiet depth/);
  assert.ok(dashboard.includes('body.dashboard-page[data-hso-theme] .account-tab[aria-selected="true"]'));
  assert.ok(dashboard.includes('border:0!important;background:transparent!important;box-shadow:none!important'));
  assert.doesNotMatch(dashboard, /account-tab-selection-indicator/);
  assert.ok(dashboard.includes("height:min(820px,calc(100dvh - 56px))!important;"));
  assert.ok(dashboard.includes("overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain"));
  assert.ok(dashboard.includes("transform:translateY(5%)!important"));
  assert.match(dashboard, /transition:none!important/);
  assert.ok(dashboard.includes("row-gap:0!important;gap:0!important"));
  assert.ok(dashboard.includes("margin:0 0 2px!important;padding:0!important"));
  assert.match(dashboard, /Frutiger Aero: subdued blue gel for account identity cards/);
  assert.match(dashboard, /rgba\(105,185,208,\.76\)/);
  assert.doesNotMatch(dashboard, /transform 520ms cubic-bezier/);
  assert.match(dashboard, /DORFic — daylight, orange, red, futurism, graphic/);
  assert.match(dashboard, /repeating-linear-gradient\(135deg/);
  assert.match(dashboard, /Frutiger Aero: no outer Jupiter panel border/);
  assert.match(dashboard, /\.account-panel\[data-account-panel="details"\] \.account-detail-card/);
  assert.match(dashboard, /DORFic/);
  assert.match(dashboard, /preview-dorfic/);
  assert.match(dashboard, /Classic Mac blue gel controls and pinstripes/);
  assert.match(dashboard, /Frutiger Aero refinement — Web 2\.0 gloss, reflective gel/);
  assert.match(dashboard, /radial-gradient\(circle at 91% 14%/);
  assert.match(dashboard, /linear-gradient\(180deg,#fff 0%,#e5ffcb 13%,#c8f47e/);
  assert.match(dashboard, /Recessed aqua wells for text entry/);
  assert.match(dashboard, /preview-frutiger-aero:before/);
  assert.match(dashboard, /prefers-reduced-transparency:reduce/);
  assert.match(dashboard, /Monospace, phosphor green, hard edges/);
  assert.doesNotMatch(dashboard, /body\.dashboard-page\[data-hso-theme="neumorphism"\]\{background-color:/);
  assert.match(dashboard, /id="hso-background-colors"/);
  assert.match(dashboard, /id="hso-background-color-add"/);
  assert.doesNotMatch(dashboard, /Blend up to eight colors into your dashboard background/);
  assert.match(dashboard, /id="hso-background-color-pick"/);
  assert.doesNotMatch(dashboard, /hso-background-image|background-image upload/i);
  assert.match(dashboard, /id="hso-site-font"/);
  assert.doesNotMatch(dashboard, /hso-font-status|fonts loaded from your Font CDN/i);
  assert.doesNotMatch(dashboard, /MaterialGlass design system by|Background artwork is (?:managed|supplied) by HSoCrack/i);
  assert.doesNotMatch(dashboard, /Background artwork is (?:managed|supplied) by HSoCrack|Members cannot upload files/i);
  assert.match(dashboard, /font-cdn-hoster-mus-api\.vercel\.app/);
  assert.match(dashboard, /id="hso-appearance-reset"/);
  assert.match(dashboard, /Rahkeen\/MaterialGlass/);
  assert.doesNotMatch(dashboard, /web port of the MaterialGlass design system/);
  assert.match(dashboard, /Windows 11 Fluent: 8px app surfaces, 4px controls, 0px where edges join/);
  assert.match(dashboard, /body\.dashboard-page\[data-hso-theme="fluent"\] \.dashboard-card[^}]*border-radius:8px!important/s);
  assert.match(dashboard, /body\.dashboard-page\[data-hso-theme="fluent"\] \.account-tab,[\s\S]*?border-radius:4px!important/);
  assert.match(dashboard, /body\.dashboard-page\[data-hso-theme="cyberpunk"\] \*,[\s\S]*?border-radius:0!important/);
  assert.match(dashboard, /body\.dashboard-page\[data-hso-theme="retro-terminal"\] \*,[\s\S]*?border-radius:0!important/);
  assert.match(dashboard, /Cyberpunk: square-edged panels and controls/);
  assert.match(dashboard, /Retro Terminal: CRT-era rectangular geometry/);
  const geometryStart = dashboard.indexOf('/* Complete geometry pass: consistent component roles');
  assert.notEqual(geometryStart, -1);
  const geometryRules = dashboard.slice(geometryStart);
  for (const theme of ['fluent', 'cyberpunk', 'retro-terminal', 'aqua', 'y2k']) {
    assert.ok(geometryRules.includes('body.dashboard-page[data-hso-theme="' + theme + '"]'), theme + ' complete geometry contract');
  }
  assert.match(geometryRules, /data-hso-theme="fluent"[^]*?border-radius:8px!important/);
  assert.match(geometryRules, /data-hso-theme="fluent"[^]*?border-radius:4px!important/);
  assert.match(geometryRules, /data-hso-theme="cyberpunk"\] \*::before/);
  assert.match(geometryRules, /data-hso-theme="retro-terminal"\] \*::before/);
  assert.match(geometryRules, /data-hso-theme="aqua"[^]*?border-radius:18px!important/);
  assert.match(geometryRules, /data-hso-theme="aqua"[^]*?border-radius:999px!important/);
  assert.match(geometryRules, /data-hso-theme="aqua"[^]*?border-radius:8px!important/);
  assert.match(geometryRules, /data-hso-theme="y2k"[^]*?border-radius:20px!important/);
  assert.match(geometryRules, /data-hso-theme="y2k"[^]*?border-radius:12px!important/);
  assert.match(geometryRules, /legacy account-detail-card highlight had a hard-coded 18px radius/);
  for (const theme of ['fluent', 'cyberpunk', 'retro-terminal', 'aqua', 'y2k']) {
    assert.ok(geometryRules.includes('body.dashboard-page[data-hso-theme="' + theme + '"] .account-detail-card::before'));
  }
  assert.match(geometryRules, /account-detail-card::after[^]*?border-radius:inherit!important/);
  assert.match(geometryRules, /data-hso-theme="fluent"[^]*?border-radius:50%!important/);
  assert.match(geometryRules, /data-hso-theme="cyberpunk"[^]*?border-radius:50%!important/);
  assert.match(geometryRules, /data-hso-theme="retro-terminal"[^]*?border-radius:50%!important/);
  assert.match(geometryRules, /data-hso-theme="aqua"[^]*?border-radius:50%!important/);
  assert.match(geometryRules, /data-hso-theme="y2k"[^]*?border-radius:50%!important/);
  assert.match(dashboard, /body\.dashboard-page\[data-hso-theme\] \.jupiter-connection\{[^}]*background:transparent!important/);
  assert.match(dashboard, /body\.dashboard-page\[data-hso-theme\] \.jupiter-connection\{[^}]*box-shadow:none!important/);
  assert.match(dashboard, /@media\(max-width:320px\)/);
  assert.match(dashboard, /env\(safe-area-inset-left\)/);
  assert.match(dashboard, /data-hso-theme="liquid-glass"/);
  assert.match(dashboard, /--hso-background-color/);
  assert.match(dashboard, /hso-theme-arrive/);
  assert.match(dashboard, /dashboard-member@example\.com/);
  assert.match(dashboard, /Email address associated with this account\./);
  assert.doesNotMatch(dashboard, /Verified by Discord|No verified email shared/);
  assert.match(dashboard, /\.dashboard-account-name\{display:block;width:100%;max-width:none;[^}]*text-align:left/);
  assert.match(dashboard, /\.dashboard-account-username\{display:block;width:100%;[^}]*text-align:left/);
  assert.doesNotMatch(dashboard, /data-name="Dashboard Member"/);
  assert.match(dashboard, /dashboard-topbar/);
  assert.match(dashboard, /width:90\.4762%;max-width:none/);
  assert.match(dashboard, /\.dashboard-shell\{position:relative;z-index:1;width:100%;height:auto;min-height:100vh;min-height:100dvh;margin:0 auto;padding:16px 0 20px/);
  assert.ok(dashboard.includes('@media(max-width:680px){.dashboard-shell{padding:12px 0 12px}'));
  assert.match(dashboard, /height:100dvh/);
  assert.match(dashboard, /\.dashboard-heading h1\{[^}]*text-align:left/);
  assert.doesNotMatch(dashboard, /dashboard-weather|dashboard-local-update/);
  assert.ok(dashboard.includes("greeting.js?v=stockton-personal-greeting-rewrite-200-20261230-r2"));
  assert.match(dashboard, /<section class="dashboard-card" id="dashboard-grades" aria-labelledby="dashboard-grades-title" hidden>/);
  assert.match(dashboard, /<h2 class="dashboard-card-title" id="dashboard-grades-title">Grades<\/h2>/);
  assert.match(dashboard, /id="grades-results" class="grades-list"/);
  assert.doesNotMatch(dashboard, /Academics|No grades saved|grades-screenshots|grades-manual|grades-editor|grades-save|tesseract\.js|screenshot import/i);
  assert.match(dashboard, /href="https:\/\/login\.jupitered\.com\/"[^>]*>Open Jupiter Ed<\/a>/);
  assert.match(dashboard, /id="jupiter-school"[^>]*value="Edison High School"/);
  assert.match(dashboard, /id="jupiter-city"[^>]*value="Stockton"/);
  assert.match(dashboard, /id="jupiter-state"[^>]*value="us_ca"/);
  assert.doesNotMatch(dashboard, /Weather data by Open-Meteo|dashboard-weather-credit|open-meteo\.com/);
  assert.match(dashboard, /margin:0 auto/);
  assert.match(dashboard, /background-attachment:fixed/);
  assert.ok(dashboard.includes("padding-top:clamp(26px,4vh,44px)"));
  assert.ok(dashboard.includes("heatwave.js?v=dashboard-stockton-palette-20261225"));
  assert.ok(dashboard.includes("backgrounds.bundle.js?v=liquid-glass-visible-refraction-20261228-r4"));
  assert.ok(dashboard.includes("backgrounds.bundle.css?v=liquid-glass-visible-refraction-20261228-r4"));
  assert.match(dashboard, /backdrop-filter:blur\(24px\) saturate\(180%\)/);
  assert.match(dashboard, /cubic-bezier\(\.34,1\.56,\.64,1\)/);
  assert.match(dashboard, /transform-origin:top right/);
  assert.match(dashboard, /id="liquid-refraction"/);
  assert.ok(dashboard.includes("svg.dashboard-effects{position:absolute;width:0;height:0;overflow:hidden"));
  assert.match(dashboard, /feTurbulence/);
  assert.match(dashboard, /feDisplacementMap/);
  assert.doesNotMatch(dashboard, /dashboard-account-card|dashboard-profile-row|dashboard-profile-avatar|dashboard-manage-account-trigger/);
  assert.match(dashboard, /id="dashboard-account-trigger"/);
  assert.match(dashboard, /aria-controls="dashboard-account-details"/);
  assert.match(dashboard, /id="manage-account-trigger"/);
  assert.match(dashboard, /class="account-settings-trigger"/);
  assert.match(dashboard, /src="icons\/settings-linear\.svg/);
  assert.match(dashboard, /aria-haspopup="dialog"/);
  assert.match(dashboard, /aria-controls="manage-account-overlay"/);
  const topbarMarkup = dashboard.slice(dashboard.indexOf('<header class="dashboard-topbar"'), dashboard.indexOf('</header>'));
  assert.match(topbarMarkup, /dashboard-account-trigger/);
  assert.ok(topbarMarkup.includes('<img class="dashboard-brand-logo" src="/assets/web/hsocrack_logo.png?v=hsocrack-wordmark-20261226" alt="HSoCrack"'));
  assert.ok(!topbarMarkup.includes('<span>HSoCrack</span>'));
  assert.ok(dashboard.includes('.dashboard-brand-logo{display:block;width:auto;height:32px'));
  assert.ok(dashboard.includes('.dashboard-brand-logo{height:23px'));
  assert.ok(dashboard.includes('.dashboard-brand-logo{height:20px'));
  assert.doesNotMatch(topbarMarkup.slice(0, topbarMarkup.indexOf('class="dashboard-account-details"')), /dashboard-account-name|dashboard-account-username|manage-account-trigger|settings-linear\.svg/);
  const accountDropdown = topbarMarkup.slice(topbarMarkup.indexOf('class="dashboard-account-details"'));
  assert.match(accountDropdown, /dashboard-account-menu-header/);
  assert.match(accountDropdown, /dashboard-account-name/);
  assert.match(accountDropdown, /dashboard-account-username/);
  assert.match(accountDropdown, /manage-account-trigger/);
  assert.match(accountDropdown, /account-settings-trigger/);
  assert.match(dashboard, /\.dashboard-account\{[^}]*width:50px;height:50px;flex:0 0 50px/);
  assert.match(dashboard, /\.dashboard-account-menu-header\{position:relative;z-index:1;display:flex;align-items:center;justify-content:space-between/);
  assert.match(dashboard, /\.dashboard-card\[hidden\]\{display:none!important\}/);
  assert.match(dashboard, /id="dashboard-grades" aria-labelledby="dashboard-grades-title" hidden/);
  assert.match(dashboard, /id="account-panel-details"/);
  assert.match(dashboard, /id="account-panel-connections"/);
  const detailsPanelAt = dashboard.indexOf('id="account-panel-details"');
  const connectionsPanelAt = dashboard.indexOf('id="account-panel-connections"');
  const audioPanelAt = dashboard.indexOf('id="account-panel-audio"');
  assert.ok(detailsPanelAt < connectionsPanelAt && connectionsPanelAt < audioPanelAt);
  const connectionsPanel = dashboard.slice(connectionsPanelAt, audioPanelAt);
  assert.match(connectionsPanel, /jupiter-connection/);
  assert.match(connectionsPanel, /hso-provider-grid/);
  assert.match(connectionsPanel, /data-provider-card="youtube"/);
  assert.match(connectionsPanel, /data-provider-card="spotify"/);
  assert.match(connectionsPanel, /data-provider-card="apple"/);
  assert.match(dashboard, /Account Center/);
  assert.doesNotMatch(dashboard, /account-modal-nav-label|YOUR SETTINGS/);
  assert.ok(dashboard.includes('grid-template-columns:minmax(220px,.95fr) minmax(0,3.05fr)'));
  assert.ok(dashboard.includes('backdrop-filter:blur(8px) saturate(128%) brightness(.82)'));
  assert.ok(dashboard.includes('transition-delay:.17s'));
  assert.ok(dashboard.includes('.account-tab[aria-selected="true"]'));
  assert.ok(dashboard.includes('.account-tab[aria-selected="true"] img'));
  assert.ok(dashboard.includes('@media(max-width:720px)'));
  assert.ok(dashboard.includes('account-panel-enter'));
  assert.match(styles, /\.account-modal-body\{[\s\S]*?flex:1 1 0%!important;[\s\S]*?height:0!important;[\s\S]*?grid-template-rows:minmax\(0,1fr\)!important/);
  assert.match(styles, /\.account-modal-content\{[\s\S]*?grid-column:2!important;[\s\S]*?height:100%!important;[\s\S]*?overflow-y:auto!important/);
  assert.match(styles, /@media\(max-width:680px\)\{[\s\S]*?grid-template-rows:auto minmax\(0,1fr\)!important/);
  assert.match(styles, /\.account-panel\[hidden\]\{\s*display:none!important/);
  assert.match(dashboard, /Log out/);
  assert.match(dashboard, /https:\/\/cdn\.discordapp\.com\/app-icons\/1582977609359294616\/hsocrack-app-icon-hash\.png/);
  assert.doesNotMatch(dashboard, /Welcome back|MEMBER SPACE|SERVER MEMBERSHIP|DISCORD ACCOUNT|dashboard-grid/);
  assert.doesNotMatch(dashboard, /d8680b1c1576ecc8\.svg|Log In with Discord/);
  assert.ok(dashboard.includes('src="/assets/web/heatwave.js?v=dashboard-stockton-palette-20261225"'));
  assert.ok(dashboard.includes('.hso-select-option-description'));
  assert.ok(dashboard.includes('.hso-select-preview-stage'));
  assert.ok(dashboard.includes('body.dashboard-page[data-hso-theme="frutiger-aero"] .hso-select-menu'));
  assert.ok(dashboard.includes('body.dashboard-page[data-hso-theme="retro-terminal"] .hso-select-menu'));
  assert.match(dashboard, /src="\/assets\/web\/account\.js\?v=[^"]+"/);
  const accountScriptResponse = await fetch(baseUrl + '/assets/web/account.js');
  assert.equal(accountScriptResponse.status, 200);
  const accountScript = await accountScriptResponse.text();
  assert.match(accountScript, /function positionCustomDropdown/);
  assert.doesNotMatch(accountScript, /BACKGROUND_DESCRIPTIONS/);
  assert.doesNotMatch(accountScript, /hso-font-preview-specimen/);
  assert.match(accountScript, /fontPreviewObserver/);
  assert.match(accountScript, /aria-haspopup/);
  assert.doesNotMatch(accountScript, /ACCOUNT_TAB_MOTION|accountTabIndicator|updateAccountTabIndicator/);
  assert.ok(accountScript.includes("function selectAccountSection(name, moveFocus = false)"));
  assert.ok(accountScript.includes("tab.setAttribute('aria-selected', String(selected))"));
  assert.doesNotMatch(accountScript, /520ms cubic-bezier/);
  const refreshStart = accountScript.indexOf('function refreshCustomDropdown(state)');
  const refreshEnd = accountScript.indexOf('function initializeCustomDropdown', refreshStart);
  const refreshSource = accountScript.slice(refreshStart, refreshEnd);
  assert.match(refreshSource, /state\.wrapper\.classList\.contains\('is-open'\)/);
  assert.doesNotMatch(refreshSource, /[^.]wrapper\.classList/);
  assert.ok(accountScript.includes("labelElement?.addEventListener('click', (event) => {"));
  assert.ok(accountScript.includes("if (!wrapper.contains(event.target)) event.preventDefault();"));
  assert.doesNotMatch(accountScript, /wallpaperCount|hso-wallpaper-count/);
  assert.match(accountScript, /document\.body\.append\(menu\)/);
  assert.match(accountScript, /window\.HSoBackgroundPreviews/);
  assert.match(accountScript, /--hso-preview-font/);
  assert.ok(dashboard.includes('src="/assets/web/jupiter-icon"'));
  assert.equal(dashboard.includes('https://login.jupitered.com/media/icon_jupiter_32.png'), false);
  assert.match(signedIn.headers.get('content-security-policy'), /script-src 'self'/);
  const csp = signedIn.headers.get('content-security-policy') || '';
  assert.match(csp, /script-src[^;]*https:\/\/static\.cloudflareinsights\.com/);
  assert.match(csp, /connect-src[^;]*https:\/\/cdn\.discordapp\.com/);
  assert.match(csp, /img-src 'self'/);
  assert.doesNotMatch(csp, /(?:connect-src|img-src)[^;]*https:\/\/login\.jupitered\.com/);
});

test('serves the Jupiter brand icon through a cached same-origin endpoint', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-jupiter-icon-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO2D7oQAAAAASUVORK5CYII=', 'base64');
  let upstreamRequests = 0;
  const fetchImpl = async (url, options = {}) => {
    assert.equal(String(url), 'https://login.jupitered.com/media/icon_jupiter_32.png');
    assert.equal(options.headers.Accept, 'image/png');
    upstreamRequests += 1;
    return new Response(png, { status: 200, headers: { 'Content-Type': 'image/png' } });
  };
  const server = createWebServer({ env: {}, store, fetchImpl, logger: { warn() {}, info() {} } });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const first = await fetch(baseUrl + '/assets/web/jupiter-icon');
  assert.equal(first.status, 200);
  assert.equal(first.headers.get('content-type'), 'image/png');
  assert.match(first.headers.get('cache-control') || '', /max-age=21600/);
  assert.deepEqual(Buffer.from(await first.arrayBuffer()), png);

  const second = await fetch(baseUrl + '/assets/web/jupiter-icon');
  assert.equal(second.status, 200);
  assert.deepEqual(Buffer.from(await second.arrayBuffer()), png);
  const head = await fetch(baseUrl + '/assets/web/jupiter-icon', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-type'), 'image/png');
  assert.equal(upstreamRequests, 1);
});

test('serves the HSoCrack navbar wordmark PNG', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-navbar-logo-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const server = createWebServer({ env: {}, store });
  const baseUrl = await listen(server);
  context.after(() => { server.close(); fs.rmSync(directory, { recursive: true, force: true }); });

  const response = await fetch(baseUrl + '/assets/web/hsocrack_logo.png?v=hsocrack-wordmark-20261226');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'image/png');
  assert.match(response.headers.get('cache-control') || '', /immutable/);
  const image = Buffer.from(await response.arrayBuffer());
  assert.deepEqual([...image.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(image.readUInt32BE(16), 430);
  assert.equal(image.readUInt32BE(20), 64);

  const head = await fetch(baseUrl + '/assets/web/hsocrack_logo.png', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-type'), 'image/png');
  assert.equal(Number(head.headers.get('content-length')), image.length);
});

test('serves the Manage account module and icons-d2 SVG assets', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-account-assets-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const server = createWebServer({ env: {}, store });
  const baseUrl = await listen(server);
  context.after(() => { server.close(); fs.rmSync(directory, { recursive: true, force: true }); });
  const moduleResponse = await fetch(baseUrl + '/assets/web/account.js');
  assert.equal(moduleResponse.status, 200);
  const moduleSource = await moduleResponse.text();
  const contentSecurityPolicy = moduleResponse.headers.get('content-security-policy') || '';
  assert.match(contentSecurityPolicy, /style-src[^;]*https:\/\/fonts\.googleapis\.com/);
  assert.match(contentSecurityPolicy, /font-src[^;]*https:\/\/fonts\.gstatic\.com/);
  assert.match(moduleSource, /sf-symbols@main\/icons\.js/);
  assert.doesNotMatch(moduleSource, /sf-symbols@main\/script\.js/);
  assert.match(moduleSource, /Settings\.svg/);
  assert.match(moduleSource, /vista-personalization\.webp/);
  assert.match(moduleSource, /paintpalette/);
  assert.match(moduleSource, /LogOut\.svg/);
  assert.match(moduleSource, /Sign006\.ico/);
  assert.match(moduleSource, /User013\.ico/);
  assert.match(moduleSource, /vista-netcenter\.webp/);
  assert.match(moduleSource, /C&M008\.ico/);
  assert.match(moduleSource, /Sign008\.ico/);
  assert.match(moduleSource, /Sign008\.ico/);
  assert.match(moduleSource, /Passkey\.svg/);
  assert.match(moduleSource, /Authenticator\.svg/);
  assert.match(moduleSource, /frutiger: '[^']+\.(?:svg|ico|webp)'/);
  assert.match(moduleSource, /manage-account-overlay/);
  assert.match(moduleSource, /APPEARANCE_STORAGE_KEY/);
  assert.match(moduleSource, /hso-theme-changing/);
  assert.match(moduleSource, /FONT_CDN_API/);
  assert.match(moduleSource, /loadSiteFonts/);
  assert.match(moduleSource, /font-cdn-hoster-mus-api\.vercel\.app/);
  assert.doesNotMatch(moduleSource, /compressBackgroundImage|createImageBitmap|hso-background-image/);
  assert.match(moduleSource, /localStorage\.setItem/);
  assert.match(moduleSource, /data-hso-theme/);
  assert.match(moduleSource, /data-hso-theme-choice/);
  assert.match(moduleSource, /account-overlay-open/);
  assert.match(moduleSource, /document\.documentElement\.classList\.add/);
  assert.match(moduleSource, /document\.documentElement\.classList\.remove/);
  assert.match(moduleSource, /is-closing/);
  assert.match(moduleSource, /requestAnimationFrame/);
  assert.match(moduleSource, /520/);
  assert.match(moduleSource, /Escape/);
  const iconResponse = await fetch(baseUrl + '/icons/settings-linear.svg');
  assert.equal(iconResponse.status, 200);
  assert.match(iconResponse.headers.get('content-type'), /image\/svg\+xml/);
  assert.match(await iconResponse.text(), /<svg/);

  for (const filename of ['Sign006.ico', 'Sign010.ico', 'User013.ico', 'App004.ico', 'App006.ico', 'Sign008.ico', 'App005.ico', 'Sign007.ico', 'Net003.ico', 'C&M008.ico', 'Sign001.ico']) {
    const frutigerIcon = await fetch(baseUrl + '/assets/web/frutiger_aero_icons/' + filename);
    assert.equal(frutigerIcon.status, 200, 'Frutiger icon ' + filename + ' should be served from the local pack');
    assert.ok((frutigerIcon.headers.get('content-type') || '').startsWith('image/x-icon'));
    assert.ok(Number(frutigerIcon.headers.get('content-length')) > 0);
  }

  const iconHead = await fetch(baseUrl + '/assets/web/frutiger_aero_icons/Sign006.ico', { method: 'HEAD' });
  assert.equal(iconHead.status, 200);
  assert.ok((iconHead.headers.get('content-type') || '').startsWith('image/x-icon'));

  for (const filename of ['Settings.svg', 'LogOut.svg', 'Password.svg', 'Passkey.svg', 'Authenticator.svg', 'Home.svg', 'New.svg', 'Radio.svg', 'Pin.svg', 'Playlist.svg', 'Search.svg', 'Shuffle.svg', 'Previous.svg', 'Pause.svg', 'Next.svg', 'Repeat.svg', 'More.svg', 'Add.svg']) {
    const frutigerIcon = await fetch(baseUrl + '/assets/web/frutiger_aero_icons/' + filename);
    assert.equal(frutigerIcon.status, 200, 'Frutiger vector icon ' + filename + ' should be served locally');
    assert.match(frutigerIcon.headers.get('content-type') || '', /image\/svg\+xml/);
    assert.match(await frutigerIcon.text(), /<svg/);
  }

  for (const filename of ['vista-movie.webp', 'vista-personalization.webp', 'vista-book-3.webp', 'vista-gamepad.webp', 'vista-netcenter.webp']) {
    const frutigerIcon = await fetch(baseUrl + '/assets/web/frutiger_aero_icons/' + filename);
    assert.equal(frutigerIcon.status, 200, 'Frutiger artwork ' + filename + ' should be served locally');
    assert.equal(frutigerIcon.headers.get('content-type'), 'image/webp');
    assert.ok(Number(frutigerIcon.headers.get('content-length')) > 0);
  }

  const invalidIcon = await fetch(baseUrl + '/assets/web/frutiger_aero_icons/..%2F..%2Fpackage.json');
  assert.equal(invalidIcon.status, 404);
});

test('serves the Heatwave background and greeting module', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-heatwave-asset-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const server = createWebServer({ env: {}, store });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const response = await fetch(baseUrl + '/assets/web/heatwave.js');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^text\/javascript/);
  const script = await response.text();
  assert.match(script, /from '\.\/heatwave-palette\.js'/);
  assert.doesNotMatch(script, /initializeDashboardControls|stocktonGreeting/);
  assert.match(script, /setInterval/);
  assert.doesNotMatch(script, /dashboard-account-details|is-rippling/);

  const paletteResponse = await fetch(baseUrl + '/assets/web/heatwave-palette.js');
  assert.equal(paletteResponse.status, 200);
  assert.match(paletteResponse.headers.get('content-type'), /^text\/javascript/);
  const paletteModule = await paletteResponse.text();
  assert.match(paletteModule, /America\/Los_Angeles/);
  assert.match(paletteModule, /#101A2B/);
  assert.match(paletteModule, /#F4C58A/);
  assert.match(paletteModule, /getStocktonAppearanceAt/);
  assert.match(paletteModule, /getStocktonSunTimes/);
  assert.match(paletteModule, /stocktonWeatherPaletteCategory/);
  assert.ok(script.includes("gl.uniform2f(locateUniform('uOrigin'), 0.5, 0.0)"));
  assert.ok(script.includes("height = Math.max(1, preview ? bounds.height : (window.innerHeight || bounds.height));"));
  assert.ok(script.includes("const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;"));
  assert.ok(script.includes("window.addEventListener('resize', resize, { passive: true });"));

  const head = await fetch(baseUrl + '/assets/web/heatwave.js', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-length'), response.headers.get('content-length'));
  const paletteHead = await fetch(baseUrl + '/assets/web/heatwave-palette.js', { method: 'HEAD' });
  assert.equal(paletteHead.status, 200);
  assert.equal(paletteHead.headers.get('content-length'), paletteResponse.headers.get('content-length'));
});


test('uses one Jupiter save form for initial linking and subsequent credential updates', () => {
  const source = fs.readFileSync(new URL('../assets/web/jupiter.js', import.meta.url), 'utf8');
  assert.equal(source.includes('jupiter-edit'), false);
  assert.equal(source.includes('editButton'), false);
  assert.equal(source.includes('form.hidden = false'), true);
  assert.equal(source.includes("method: 'PUT'"), true);
  const saveStart = source.indexOf("form.addEventListener('submit'");
  const saveEnd = source.indexOf("checkButton.addEventListener", saveStart);
  const saveHandler = source.slice(saveStart, saveEnd);
  assert.ok(saveHandler.includes("passwordInput.value = ''"));
  assert.equal(saveHandler.includes('form.reset()'), false);
});


test('Pages identity, mobile navigation, and account security controls stay in sync', () => {
  const bootstrap = fs.readFileSync(new URL('../assets/web/pages-bootstrap.js', import.meta.url), 'utf8');
  const security = fs.readFileSync(new URL('../assets/web/security.js', import.meta.url), 'utf8');
  const account = fs.readFileSync(new URL('../assets/web/account.js', import.meta.url), 'utf8');
  const server = fs.readFileSync(new URL('../src/web/server.js', import.meta.url), 'utf8');
  const styles = fs.readFileSync(new URL('../src/web/theme-styles.js', import.meta.url), 'utf8');
  const liquidGlassStyles = fs.readFileSync(new URL('../assets/web/liquid-glass-system.css', import.meta.url), 'utf8');
  assert.match(bootstrap, /avatarDecorationUrl/);
  assert.match(bootstrap, /updateAvatarStack\('dashboard-account-avatar'/);
  assert.match(bootstrap, /updateAvatarStack\('hso-account-discord-avatar'/);
  assert.match(server, /avatarDecorationUrl: avatarDecorationImageUrl\(user\.discordAvatarDecorationAsset\)/);
  assert.match(server, /if \(!user\.discordAvatarDecorationAsset && config\.guildId && config\.botToken\)/);
  assert.match(server, /discordAvatarDecorationCheckedAtMs/);
  assert.ok(styles.includes('border-radius:0!important;box-shadow:none!important;'));
  assert.ok(styles.includes('width:134%!important;height:134%!important;max-width:none!important;'));
  assert.match(server, /id="hso-password-confirm-overlay"/);
  assert.doesNotMatch(server, /id="hso-password-totp-code"/);
  assert.doesNotMatch(server, /id="hso-passkey-name"/);
  assert.doesNotMatch(server, /Register up to five passkeys using your device/);
  assert.doesNotMatch(server, /Use an authenticator app that supports time-based one-time passwords/);
  assert.doesNotMatch(server, /id="hso-totp-status"/);
  assert.match(security, /password\/passkey\/options/);
  assert.match(security, /password\/passkey\/verify/);
  assert.match(security, /const name = 'This device'/);
  assert.match(styles, /#dashboard-topbar\.dashboard-topbar\{[\s\S]*?position:fixed!important/);
  assert.match(styles, /@media\(min-width:681px\) and \(max-width:900px\)[\s\S]*?grid-template-columns:minmax\(168px,\.95fr\) minmax\(0,3\.05fr\)!important/);
  assert.match(styles, /account-modal-sidebar\{grid-column:1!important;grid-row:1!important[\s\S]*?border-bottom:0!important/);
  assert.match(styles, /account-modal-content\{display:block!important;grid-column:2!important;grid-row:1!important[\s\S]*?overflow-y:auto!important/);
  assert.match(liquidGlassStyles, /@media \(max-width: 680px\)/);
  assert.doesNotMatch(liquidGlassStyles, /@media \(max-width: 900px\) \{\s*body\.dashboard-page\[data-hso-theme="liquid-glass"\] \.account-modal-body/);
  assert.match(styles, /bottom:calc\(10px \+ env\(safe-area-inset-bottom\)\)!important/);
  assert.ok(styles.includes('z-index:120!important;max-height:calc(100dvh - 112px - env(safe-area-inset-bottom))!important'));
  assert.doesNotMatch(styles, /\.dashboard-account-details\{\s*top:auto!important;bottom:calc\(100% \+ 12px\)/);
  assert.ok(styles.includes('body.account-overlay-open #dashboard-topbar{z-index:40!important}'));
  assert.ok(styles.includes('margin-left:0!important;padding:6px 10px!important;gap:0!important'));
  assert.ok(styles.includes('#dashboard-app-icon.dashboard-app-icon{display:none!important}'));
  assert.ok(styles.includes('width:41px!important;height:41px!important;flex:0 0 41px!important'));
  assert.ok(styles.includes('width:38px!important;height:38px!important;flex-basis:38px!important'));
  assert.match(styles, /grid-template-columns:repeat\(3,minmax\(0,1fr\)\)!important/);
  assert.match(styles, /data-hso-theme="frutiger-aero"[\s\S]*?\.account-modal-close:focus-visible[\s\S]*?border:0!important/);
  assert.match(server, /purpose: 'passkey_authentication'/);
  assert.doesNotMatch(server, /password_change_passkey/);
  assert.match(server, /id="hso-background-colors"/);
  assert.match(server, /id="hso-background-color-add"/);
  assert.match(account, /backgroundColors: Object\.freeze\(\['#0e1729'\]\)/);
  assert.match(account, /slice\(0, 8\)/);
  assert.match(account, /function renderBackgroundColors\(\)/);
  assert.match(account, /--hso-background-gradient/);
  assert.match(server, /icons\/close-circle-linear\.svg/);
  assert.ok(styles.includes('max-height:19.8px!important'));
  assert.ok(styles.includes('max-height:17.1px!important'));
  assert.ok(styles.includes('border:0!important;outline:0!important;background:transparent!important;box-shadow:none!important'));
  assert.ok(styles.includes('body.dashboard-page #hso-passkey-add,'));
  assert.ok(!styles.includes('body.dashboard-page .account-modal-close,'));
  assert.ok(styles.includes('body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal-close,'));
  assert.ok(styles.includes('margin-top:3%!important'));
  const appPagesStyles = fs.readFileSync(new URL('../assets/web/app-pages.css', import.meta.url), 'utf8');
  const musicSource = fs.readFileSync(new URL('../assets/web/music.js', import.meta.url), 'utf8');
  const gradesSource = fs.readFileSync(new URL('../assets/web/grades.js', import.meta.url), 'utf8');
  assert.match(appPagesStyles, /#hso-music-mini-player\s*\{\s*position:absolute!important;/);
  assert.match(appPagesStyles, /left:calc\(var\(--hso-music-page-gutter\) \+ var\(--hso-music-sidebar-width\) \+ var\(--hso-music-column-gap\)\)/);
  assert.match(appPagesStyles, /right:var\(--hso-music-page-gutter\)/);
  assert.match(appPagesStyles, /padding:0 var\(--hso-music-page-gutter\)/);
  assert.match(appPagesStyles, /\.hso-music-sidebar\s*\{[\s\S]*?height:100%;[\s\S]*?display:flex;/);
  assert.match(musicSource, /hso-music-now-kicker/);
  assert.match(musicSource, /data-player-shuffle[^>]*><svg/);
  assert.match(musicSource, /play\.innerHTML = state\.isPlaying/);
  assert.match(appPagesStyles, /\.dashboard-topbar\s*\{\s*position:fixed!important;[\s\S]*?width:auto;[\s\S]*?max-width:1440px/);
  assert.doesNotMatch(appPagesStyles, /\.dashboard-topbar\s*\{[^}]*width:90\.4762%/);
  assert.match(appPagesStyles, /left:max\(10px,env\(safe-area-inset-left\)\);[\s\S]*?right:max\(10px,env\(safe-area-inset-right\)\)/);
  assert.match(gradesSource, /Loading grades/);
  assert.match(gradesSource, /No grades are available for this Jupiter account yet/);
  assert.match(gradesSource, /Grades are temporarily unavailable/);
  assert.match(gradesSource, /hso:grades-connection-ready/);
  assert.match(gradesSource, /reloadAfterCurrentRequest/);
  assert.match(account, /'music-note-2-linear\.svg': \{ material: 'graphic_eq', sf: 'waveform', frutiger: 'Media009\.ico' \}/);
  const selectSectionStart = account.indexOf('function selectAccountSection(name, moveFocus = false)');
  const selectSectionEnd = account.indexOf('\nfunction positionAvatarMenu()', selectSectionStart);
  const selectSectionSource = account.slice(selectSectionStart, selectSectionEnd);
  assert.match(selectSectionSource, /panel\.scrollTop = 0/);
  assert.match(selectSectionSource, /content\.scrollTop = 0/);
});
