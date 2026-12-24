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
const backgroundImageInput = document.getElementById('hso-background-image');
const backgroundClearButton = document.getElementById('hso-background-clear');
const siteFontSelect = document.getElementById('hso-site-font');
const appearanceResetButton = document.getElementById('hso-appearance-reset');
const appearanceStatus = document.getElementById('hso-customization-status');
const APPEARANCE_STORAGE_KEY = 'hsocrack:appearance:v1';
const DEFAULT_APPEARANCE = Object.freeze({
  theme: 'liquid-glass',
  backgroundColor: '#0e1729',
  siteFont: 'system',
  backgroundImage: '',
});
const SITE_FONT_STACKS = Object.freeze({
  system: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  inter: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  segoe: '"Segoe UI", Tahoma, sans-serif',
  avenir: '"Avenir Next", Avenir, sans-serif',
  arial: 'Arial, Helvetica, sans-serif',
  georgia: 'Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, SFMono-Regular, Consolas, monospace',
});
const ALLOWED_THEMES = new Set([
  'liquid-glass', 'material-3', 'frutiger-aero', 'y2k', 'aqua',
  'material-3-glass', 'fluent', 'neumorphism', 'minimal', 'cyberpunk', 'retro-terminal',
]);
let appearance = { ...DEFAULT_APPEARANCE };
let themeAnimationTimer = null;

let closeTimer = null;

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
  closeTimer = window.setTimeout(restoreDashboardAfterOverlay, reducedMotion ? 0 : 520);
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
    if (Object.prototype.hasOwnProperty.call(SITE_FONT_STACKS, stored.siteFont)) next.siteFont = stored.siteFont;
    if (typeof stored.backgroundImage === 'string' &&
        stored.backgroundImage.length <= 2_000_000 &&
        /^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(stored.backgroundImage)) {
      next.backgroundImage = stored.backgroundImage;
    }
    return next;
  } catch {
    return { ...DEFAULT_APPEARANCE };
  }
}

function setAppearanceStatus(message, state = 'info') {
  if (!appearanceStatus) return;
  appearanceStatus.textContent = message;
  appearanceStatus.dataset.state = state;
}

function saveAppearance() {
  try {
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(appearance));
    setAppearanceStatus('Saved in this browser. Your background image stays on this device.');
    return true;
  } catch {
    setAppearanceStatus('Could not save these settings. Your browser storage may be full.', 'error');
    return false;
  }
}

function applyAppearance({ animate = false } = {}) {
  if (!document.body) return;
  document.body.dataset.hsoTheme = appearance.theme;
  document.body.style.setProperty('--hso-background-color', appearance.backgroundColor);
  document.documentElement.style.setProperty('--hso-site-font', SITE_FONT_STACKS[appearance.siteFont] || SITE_FONT_STACKS.system);
  if (appearance.backgroundImage) {
    document.body.style.setProperty('--hso-background-image', 'url("' + appearance.backgroundImage + '")');
  } else {
    document.body.style.removeProperty('--hso-background-image');
  }
  document.body.dataset.hsoCustomBackground = String(
    appearance.backgroundColor !== DEFAULT_APPEARANCE.backgroundColor || Boolean(appearance.backgroundImage)
  );
  for (const choice of themeChoices) {
    choice.setAttribute('aria-pressed', String(choice.dataset.hsoThemeChoice === appearance.theme));
  }
  if (backgroundColorInput) backgroundColorInput.value = appearance.backgroundColor;
  if (siteFontSelect) siteFontSelect.value = appearance.siteFont;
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

async function compressBackgroundImage(file) {
  if (!file || !/^image\/(?:png|jpeg|webp)$/i.test(file.type)) {
    throw new Error('Choose a PNG, JPEG, or WebP image.');
  }
  if (file.size > 12 * 1024 * 1024) throw new Error('Choose an image smaller than 12 MB.');
  let image;
  let objectUrl = '';
  try {
    if (typeof window.createImageBitmap === 'function') {
      image = await window.createImageBitmap(file);
    } else {
      objectUrl = URL.createObjectURL(file);
      image = await new Promise((resolve, reject) => {
        const loaded = new Image();
        loaded.onload = () => resolve(loaded);
        loaded.onerror = () => reject(new Error('The selected image could not be opened.'));
        loaded.src = objectUrl;
      });
    }
    if (!image.width || !image.height || image.width * image.height > 40_000_000) {
      throw new Error('Choose an image with no more than 40 megapixels.');
    }
    const scale = Math.min(1, 1800 / image.width, 1200 / image.height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Your browser could not prepare the selected image.');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8));
    if (!blob) throw new Error('Your browser could not compress the selected image.');
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Your browser could not read the selected image.'));
      reader.readAsDataURL(blob);
    });
    if (dataUrl.length > 2_000_000) throw new Error('That image is still too large after compression. Try a smaller image.');
    return dataUrl;
  } finally {
    image?.close?.();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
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

siteFontSelect?.addEventListener('change', () => {
  const siteFont = siteFontSelect.value;
  if (Object.prototype.hasOwnProperty.call(SITE_FONT_STACKS, siteFont)) {
    updateAppearance({ siteFont }, { animate: true });
  }
});

backgroundImageInput?.addEventListener('change', async () => {
  const file = backgroundImageInput.files?.[0];
  if (!file) return;
  setAppearanceStatus('Preparing your background image locally…');
  backgroundImageInput.disabled = true;
  try {
    const backgroundImage = await compressBackgroundImage(file);
    updateAppearance({ backgroundImage }, { animate: true });
  } catch (error) {
    setAppearanceStatus(error?.message || 'The background image could not be saved.', 'error');
    backgroundImageInput.value = '';
  } finally {
    backgroundImageInput.disabled = false;
  }
});

backgroundClearButton?.addEventListener('click', () => {
  updateAppearance({ backgroundImage: '' });
  if (backgroundImageInput) backgroundImageInput.value = '';
  setAppearanceStatus('Background image removed. Your color and theme are unchanged.');
});

appearanceResetButton?.addEventListener('click', () => {
  appearance = { ...DEFAULT_APPEARANCE };
  applyAppearance({ animate: true });
  try {
    window.localStorage.removeItem(APPEARANCE_STORAGE_KEY);
    setAppearanceStatus('Appearance reset to the HSoCrack defaults.');
  } catch {
    saveAppearance();
  }
  if (backgroundImageInput) backgroundImageInput.value = '';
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
  document.body.classList.remove('account-overlay-open');
  if (dashboardShell) {
    dashboardShell.inert = false;
    dashboardShell.removeAttribute('aria-hidden');
  }
  overlay?.classList.remove('is-open', 'is-closing');
  setAvatarMenuOpen(false);
}, { once: true });
