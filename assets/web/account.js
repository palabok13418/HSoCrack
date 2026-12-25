const trigger = document.getElementById('manage-account-trigger');
const avatarAccount = document.getElementById('dashboard-account');
const avatarTrigger = document.getElementById('dashboard-account-trigger');
const avatarMenu = document.getElementById('dashboard-account-details');
const overlay = document.getElementById('manage-account-overlay');
const modal = overlay?.querySelector('.account-modal');
const closeButton = document.getElementById('account-overlay-close');
const tabs = [...document.querySelectorAll('[data-account-tab]')];
const panels = [...document.querySelectorAll('[data-account-panel]')];
const gradesCard = document.getElementById('dashboard-grades');
const dashboardShell = document.querySelector('.dashboard-shell');
const themeChoices = [...document.querySelectorAll('[data-hso-theme-choice]')];
const backgroundColorInput = document.getElementById('hso-background-color');
const backgroundEffectSelect = document.getElementById('hso-background-effect');
const siteFontSelect = document.getElementById('hso-site-font');
const appearanceResetButton = document.getElementById('hso-appearance-reset');
const appearanceStatus = document.getElementById('hso-customization-status');
const APPEARANCE_STORAGE_KEY = 'hsocrack:appearance:v1';
const DEFAULT_APPEARANCE = Object.freeze({
  theme: 'liquid-glass',
  backgroundColor: '#0e1729',
  backgroundEffect: 'heatwave',
  siteFont: 'system',
});
const FONT_CDN_ORIGIN = 'https://font-cdn-hoster-mus-api.vercel.app';
const FONT_CDN_API = FONT_CDN_ORIGIN + '/api/fonts';
const SITE_FONT_FALLBACK = '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const availableSiteFonts = new Map();
const loadedSiteFonts = new Set();
const ALLOWED_THEMES = new Set([
  'liquid-glass', 'material-3', 'frutiger-aero', 'y2k', 'aqua',
  'material-3-glass', 'fluent', 'neumorphism', 'minimal', 'cyberpunk', 'retro-terminal',
]);
const ALLOWED_BACKGROUNDS = new Set([
  'heatwave', 'antigravity', 'aero-shards', 'crt-warp', 'gradient-waves', 'faulty-terminal', 'iridescence',
]);
let appearance = { ...DEFAULT_APPEARANCE };
let themeAnimationTimer = null;

let closeTimer = null;

let lensingTimer = null;
let lensingSurface = null;

function pulseLiquidGlass(surface) {
  if (!surface || document.body?.dataset.hsoTheme !== 'liquid-glass') return;
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const reducedTransparency = window.matchMedia?.('(prefers-reduced-transparency: reduce)')?.matches;
  const displacement = document.getElementById('liquid-displacement');
  if (reducedMotion || reducedTransparency || !displacement) return;
  if (lensingTimer !== null) window.clearTimeout(lensingTimer);
  lensingSurface?.classList.remove('is-rippling');
  lensingSurface = surface;
  surface.classList.add('is-rippling');
  displacement.setAttribute('scale', '6');
  window.requestAnimationFrame(() => {
    displacement.setAttribute('scale', '2');
    lensingTimer = window.setTimeout(() => {
      displacement.setAttribute('scale', '0');
      lensingSurface?.classList.remove('is-rippling');
      lensingSurface = null;
      lensingTimer = null;
    }, 170);
  });
}

function installLiquidGlassPointerLighting() {
  const surfaces = [
    document.getElementById('dashboard-topbar'),
    avatarTrigger,
    avatarMenu,
    modal,
  ].filter(Boolean);
  for (const surface of surfaces) {
    surface.addEventListener('pointermove', (event) => {
      if (event.pointerType === 'touch' || document.body?.dataset.hsoTheme !== 'liquid-glass') return;
      const bounds = surface.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const x = Math.max(0, Math.min(100, ((event.clientX - bounds.left) / bounds.width) * 100));
      const y = Math.max(0, Math.min(100, ((event.clientY - bounds.top) / bounds.height) * 100));
      surface.style.setProperty('--mouse-x', x.toFixed(1) + '%');
      surface.style.setProperty('--mouse-y', y.toFixed(1) + '%');
    }, { passive: true });
    surface.addEventListener('pointerleave', () => {
      surface.style.setProperty('--mouse-x', '50%');
      surface.style.setProperty('--mouse-y', '40%');
    }, { passive: true });
  }
}
installLiquidGlassPointerLighting();


function selectAccountSection(name, moveFocus = false) {
  for (const tab of tabs) {
    const selected = tab.dataset.accountTab === name;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
  }
  for (const panel of panels) panel.hidden = panel.dataset.accountPanel !== name;
  if (moveFocus) tabs.find((tab) => tab.dataset.accountTab === name)?.focus();
}

function setAvatarMenuOpen(open) {
  if (!avatarAccount || !avatarTrigger || !avatarMenu) return;
  avatarAccount.classList.toggle('is-open', open);
  avatarAccount.dataset.open = String(open);
  avatarTrigger.setAttribute('aria-expanded', String(open));
  avatarMenu.setAttribute('aria-hidden', String(!open));
  if (open) pulseLiquidGlass(avatarAccount);
}

function restoreDashboardAfterOverlay() {
  if (!overlay) return;
  overlay.hidden = true;
  overlay.setAttribute('aria-hidden', 'true');
  overlay.classList.remove('is-open', 'is-closing');
  document.documentElement.classList.remove('account-overlay-open');
  document.documentElement.classList.remove('account-overlay-open');
  document.body.classList.remove('account-overlay-open');
  if (dashboardShell) {
    dashboardShell.inert = false;
    dashboardShell.removeAttribute('aria-hidden');
  }
  trigger?.setAttribute('aria-expanded', 'false');
  closeTimer = null;
  avatarTrigger?.focus();
}

function openAccountOverlay() {
  if (!overlay || !trigger || !modal || overlay.classList.contains('is-open')) return;
  if (closeTimer !== null) {
    window.clearTimeout(closeTimer);
    closeTimer = null;
  }

  // First freeze the page and reveal its soft blur. The glass panel enters after the blur begins.
  setAvatarMenuOpen(false);
  overlay.hidden = false;
  overlay.setAttribute('aria-hidden', 'false');
  overlay.classList.remove('is-closing', 'is-open');
  document.documentElement.classList.add('account-overlay-open');
  document.body.classList.add('account-overlay-open');
  trigger.setAttribute('aria-expanded', 'true');
  if (dashboardShell) {
    dashboardShell.inert = true;
    dashboardShell.setAttribute('aria-hidden', 'true');
  }
  selectAccountSection('details');

  const frame = window.requestAnimationFrame?.bind(window) || ((callback) => window.setTimeout(callback, 16));
  frame(() => frame(() => {
    if (!overlay.hidden && !overlay.classList.contains('is-closing')) {
      overlay.classList.add('is-open');
      pulseLiquidGlass(modal);
    }
  }));
  closeButton?.focus();
}

function closeAccountOverlay() {
  if (!overlay || overlay.hidden || overlay.classList.contains('is-closing')) return;
  overlay.classList.remove('is-open');
  overlay.classList.add('is-closing');
  trigger?.setAttribute('aria-expanded', 'false');

  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const liquidGlass = document.body?.dataset.hsoTheme === 'liquid-glass';
  closeTimer = window.setTimeout(restoreDashboardAfterOverlay, reducedMotion ? 0 : (liquidGlass ? 420 : 520));
}

trigger?.addEventListener('click', openAccountOverlay);
closeButton?.addEventListener('click', closeAccountOverlay);

avatarTrigger?.addEventListener('click', (event) => {
  event.stopPropagation();
  setAvatarMenuOpen(avatarAccount?.dataset.open !== 'true');
});

document.addEventListener('pointerdown', (event) => {
  if (avatarAccount && !avatarAccount.contains(event.target)) setAvatarMenuOpen(false);
});

overlay?.addEventListener('click', (event) => {
  if (event.target?.matches?.('[data-account-close]')) closeAccountOverlay();
});

for (const tab of tabs) {
  tab.addEventListener('click', () => selectAccountSection(tab.dataset.accountTab));
  tab.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const current = tabs.indexOf(tab);
    const next = event.key === 'Home' ? 0
      : event.key === 'End' ? tabs.length - 1
        : (current + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
    selectAccountSection(tabs[next].dataset.accountTab, true);
  });
}

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (overlay && !overlay.hidden) {
      event.preventDefault();
      closeAccountOverlay();
    } else if (avatarAccount?.dataset.open === 'true') {
      event.preventDefault();
      setAvatarMenuOpen(false);
      avatarTrigger?.focus();
    }
    return;
  }
  if (!overlay || overlay.hidden || overlay.classList.contains('is-closing') || event.key !== 'Tab') return;
  const focusable = [...overlay.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),[tabindex="0"]')]
    .filter((element) => !element.closest('[hidden]'));
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});


function readAppearance() {
  try {
    const stored = JSON.parse(window.localStorage.getItem(APPEARANCE_STORAGE_KEY) || '{}');
    const next = { ...DEFAULT_APPEARANCE };
    if (ALLOWED_THEMES.has(stored.theme)) next.theme = stored.theme;
    if (typeof stored.backgroundColor === 'string' && /^#[0-9a-f]{6}$/i.test(stored.backgroundColor)) {
      next.backgroundColor = stored.backgroundColor;
    }
    if (ALLOWED_BACKGROUNDS.has(stored.backgroundEffect)) next.backgroundEffect = stored.backgroundEffect;
    if (typeof stored.siteFont === 'string' && /^[A-Za-z0-9 ._()'-]{1,80}$/.test(stored.siteFont)) next.siteFont = stored.siteFont;
    return next;
  } catch {
    return { ...DEFAULT_APPEARANCE };
  }
}

function setAppearanceStatus(message, state = 'info') {
  if (!appearanceStatus) return;
  appearanceStatus.hidden = false;
  appearanceStatus.textContent = message;
  appearanceStatus.dataset.state = state;
}

function saveAppearance() {
  try {
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(appearance));
    setAppearanceStatus('Saved in this browser.');
    return true;
  } catch {
    setAppearanceStatus('Could not save these settings. Your browser storage may be full.', 'error');
    return false;
  }
}

function applyAppearance({ animate = false } = {}) {
  if (!document.body) return;
  document.body.dataset.hsoTheme = appearance.theme;
  document.body.dataset.hsoBackground = appearance.backgroundEffect;
  document.dispatchEvent(new CustomEvent('hso:background-change', {
    detail: { background: appearance.backgroundEffect },
  }));
  document.body.style.setProperty('--hso-background-color', appearance.backgroundColor);
  const selectedFont = availableSiteFonts.get(appearance.siteFont);
  document.documentElement.style.setProperty('--hso-site-font',
    selectedFont ? '"' + selectedFont.family.replace(/["\\]/g, '') + '", ' + SITE_FONT_FALLBACK : SITE_FONT_FALLBACK);
  document.body.dataset.hsoCustomBackground = String(appearance.backgroundColor !== DEFAULT_APPEARANCE.backgroundColor);
  for (const choice of themeChoices) {
    choice.setAttribute('aria-pressed', String(choice.dataset.hsoThemeChoice === appearance.theme));
  }
  if (backgroundColorInput) backgroundColorInput.value = appearance.backgroundColor;
  if (backgroundEffectSelect) backgroundEffectSelect.value = appearance.backgroundEffect;
  if (siteFontSelect && (appearance.siteFont === 'system' || availableSiteFonts.has(appearance.siteFont))) siteFontSelect.value = appearance.siteFont;
  if (animate) {
    document.body.classList.remove('hso-theme-changing');
    void document.body.offsetWidth;
    document.body.classList.add('hso-theme-changing');
    if (themeAnimationTimer !== null) window.clearTimeout(themeAnimationTimer);
    themeAnimationTimer = window.setTimeout(() => {
      document.body.classList.remove('hso-theme-changing');
      themeAnimationTimer = null;
    }, 720);
  }
}

function updateAppearance(patch, { animate = false } = {}) {
  appearance = { ...appearance, ...patch };
  applyAppearance({ animate });
  saveAppearance();
}


for (const choice of themeChoices) {
  choice.addEventListener('click', () => {
    const theme = choice.dataset.hsoThemeChoice;
    if (!ALLOWED_THEMES.has(theme)) return;
    updateAppearance({ theme }, { animate: true });
  });
}

backgroundColorInput?.addEventListener('input', () => {
  const color = backgroundColorInput.value;
  if (/^#[0-9a-f]{6}$/i.test(color)) updateAppearance({ backgroundColor: color });
});

backgroundEffectSelect?.addEventListener('change', () => {
  const backgroundEffect = backgroundEffectSelect.value;
  if (ALLOWED_BACKGROUNDS.has(backgroundEffect)) updateAppearance({ backgroundEffect });
});

async function selectSiteFont(siteFont) {
  if (siteFont === 'system') { updateAppearance({ siteFont }, { animate: true }); return; }
  const font = availableSiteFonts.get(siteFont);
  if (!font) return;
  try {
    if (!loadedSiteFonts.has(siteFont)) {
      const face = new FontFace(siteFont, 'url("' + FONT_CDN_ORIGIN + encodeURI(font.urlPath.replace(/["\\]/g, '')) + '")',
        { style: 'normal', weight: '400', display: 'swap' });
      document.fonts.add(await face.load());
      loadedSiteFonts.add(siteFont);
    }
    updateAppearance({ siteFont }, { animate: true });
  } catch {
    setAppearanceStatus('That font could not be loaded from your Font CDN. The previous font is still active.', 'error');
  }
}
siteFontSelect?.addEventListener('change', () => selectSiteFont(siteFontSelect.value));
async function loadSiteFonts() {
  if (!siteFontSelect) return;
  try {
    const response = await fetch(FONT_CDN_API, { headers: { Accept: 'application/json' }, credentials: 'omit' });
    if (!response.ok) throw new Error('Font catalogue unavailable');
    const payload = await response.json();
    if (!payload?.success || !Array.isArray(payload.fonts)) throw new Error('Invalid font catalogue');
    const unique = new Map();
    for (const font of payload.fonts) {
      if (!font || typeof font.family !== 'string' || !/^[A-Za-z0-9 ._()'-]{1,80}$/.test(font.family) ||
          typeof font.urlPath !== 'string' || !/^\/fonts\/[A-Za-z0-9._/ ()'-]+\.(?:woff2?|ttf|otf)$/i.test(font.urlPath)) continue;
      if (!unique.has(font.family)) unique.set(font.family, font);
    }
    for (const [family, font] of unique) {
      availableSiteFonts.set(family, font);
      const option = document.createElement('option'); option.value = family; option.textContent = family; siteFontSelect.append(option);
    }
    if (appearance.siteFont !== 'system' && availableSiteFonts.has(appearance.siteFont)) {
      siteFontSelect.value = appearance.siteFont;
      await selectSiteFont(appearance.siteFont);
    } else if (appearance.siteFont !== 'system') {
      appearance.siteFont = 'system'; saveAppearance(); applyAppearance();
    }
  } catch {
    if (appearance.siteFont !== 'system') { appearance.siteFont = 'system'; applyAppearance(); }
  }
}
loadSiteFonts();

appearanceResetButton?.addEventListener('click', () => {
  appearance = { ...DEFAULT_APPEARANCE };
  applyAppearance({ animate: true });
  try {
    window.localStorage.removeItem(APPEARANCE_STORAGE_KEY);
    setAppearanceStatus('Appearance reset to the HSoCrack defaults.');
  } catch {
    saveAppearance();
  }
});

appearance = readAppearance();
applyAppearance();

window.addEventListener('hso:jupiter-connection', (event) => {
  if (!gradesCard) return;
  const connected = Boolean(event.detail?.connected);
  gradesCard.hidden = !connected;
  if (connected) window.dispatchEvent(new CustomEvent('hso:grades-connection-ready'));
});

window.addEventListener('pagehide', () => {
  if (closeTimer !== null) window.clearTimeout(closeTimer);
  if (lensingTimer !== null) window.clearTimeout(lensingTimer);
  lensingSurface?.classList.remove('is-rippling');
  lensingSurface = null;
  document.getElementById('liquid-displacement')?.setAttribute('scale', '0');
  document.body.classList.remove('account-overlay-open');
  if (dashboardShell) {
    dashboardShell.inert = false;
    dashboardShell.removeAttribute('aria-hidden');
  }
  overlay?.classList.remove('is-open', 'is-closing');
  setAvatarMenuOpen(false);
}, { once: true });
