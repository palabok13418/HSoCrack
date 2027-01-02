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
const backgroundColorsContainer = document.getElementById('hso-background-colors');
const addBackgroundColorButton = document.getElementById('hso-background-color-add');
const backgroundColorsCount = document.getElementById('hso-background-colors-count');
const backgroundEffectSelect = document.getElementById('hso-background-effect');
const animatedAlbumCoversToggle = document.getElementById('hso-animated-album-covers');
const siteFontSelect = document.getElementById('hso-site-font');
const appearanceResetButton = document.getElementById('hso-appearance-reset');
const appearanceStatus = document.getElementById('hso-customization-status');
const liquidGlassSettingsPanel = document.getElementById('hso-liquid-glass-settings');
const liquidGlassSettingControls = [...document.querySelectorAll('[data-hso-liquid-glass-setting]')];
const wallpaperButton = document.getElementById('hso-wallpaper-open');
const wallpaperOverlay = document.getElementById('hso-wallpaper-overlay');
const wallpaperModal = wallpaperOverlay?.querySelector('.wallpaper-modal');
const wallpaperGrid = document.getElementById('hso-wallpaper-grid');
const wallpaperCloseButton = document.getElementById('hso-wallpaper-close');
const wallpaperLayer = document.getElementById('hso-wallpaper-layer');
const heatwaveCanvas = document.getElementById('heatwave-canvas');
const backgroundRoot = document.getElementById('hso-background-root');
const APPEARANCE_STORAGE_KEY = 'hsocrack:appearance:v1';
const DEFAULT_LIQUID_GLASS = Object.freeze({
  material: 'regular',
  transparency: 65,
  refraction: 14,
  frost: 1.15,
  dispersion: 0.018,
  specular: 46,
  lightAngle: -90,
  cornerRadius: 30,
  spring: 50,
  reduceMotion: false,
  reduceTransparency: false,
  increaseContrast: false,
});
const LIQUID_GLASS_MATERIALS = new Set(['regular', 'clear', 'tinted', 'clear-bar']);
const DEFAULT_APPEARANCE = Object.freeze({
  theme: 'liquid-glass',
  backgroundColor: '#0e1729',
  backgroundColors: Object.freeze(['#0e1729']),
  backgroundEffect: 'heatwave',
  wallpaper: '',
  siteFont: 'system',
  animatedAlbumCovers: false,
  liquidGlass: DEFAULT_LIQUID_GLASS,
});
const FONT_CDN_ORIGIN = 'https://font-cdn-hoster-mus-api.vercel.app';
const FONT_CDN_API = FONT_CDN_ORIGIN + '/api/fonts';
const SITE_FONT_FALLBACK = '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const availableSiteFonts = new Map();
const loadedSiteFonts = new Set();
const pendingSiteFonts = new Map();
const ALLOWED_THEMES = new Set([
  'liquid-glass', 'material-3', 'frutiger-aero', 'dorfic', 'y2k', 'aqua',
  'material-3-glass', 'fluent', 'neumorphism', 'minimal', 'cyberpunk', 'retro-terminal',
]);
const ALLOWED_BACKGROUNDS = new Set([
  'heatwave', 'antigravity', 'aero-shards', 'crt-warp', 'gradient-waves', 'faulty-terminal', 'iridescence',
]);
const WALLPAPER_FILES = Object.freeze(["acer_1.jpg","acer_8.jpg","asadal_stock_220.jpg","asadal_stock_7.jpg","Bloom-wallpaper-OLED.jpg","hp_15.jpg","hp_3.jpg","hp_6.jpg","lenovo_39.jpg","mac_os_10.jpg","mac_os_14.jpg","mac_os_15.jpg","mac_os_2.jpg","mac_os_23.jpg","mac_os_36.jpg","mac_os_38.jpg","mac_os_39.jpg","mac_os_40.jpg","mac_os_43.jpg","mac_os_45.jpg","miscellaneous_12.jpg","miscellaneous_29.jpg","miscellaneous_31.jpg","perfect_hue_11.jpg","perfect_hue_23.jpg","perfect_hue_3.jpg","perfect_hue_5.jpg","windows_7_2.jpg","windows_stock_photos_22.jpg","windows_stock_photos_4.jpg","windows_stock_photos_63.jpg","windows_xp_14.jpg"]);
const ALLOWED_WALLPAPERS = new Set(WALLPAPER_FILES);
const WALLPAPER_ASSET_PREFIX = '/assets/web/wallpaper/';
const WALLPAPER_PREVIEW_ASSET_PREFIX = '/assets/web/wallpaper-previews/';
const WALLPAPER_OVERLAY_BACKGROUNDS = new Set(['antigravity', 'aero-shards']);
let appearance = { ...DEFAULT_APPEARANCE };
let themeAnimationTimer = null;

let closeTimer = null;

if (avatarMenu && avatarMenu.parentElement !== document.body) {
  avatarMenu.classList.add('hso-account-popover');
  document.body.append(avatarMenu);
}

const THEME_ICON_MAP = Object.freeze({
  // Match each action to a verified Vista/Aero symbol, not merely a glossy-looking file.
  'settings-linear.svg': { material: 'settings', sf: 'gear', frutiger: 'Settings.svg' },
  'logout-2-linear.svg': { material: 'logout', sf: 'rectangle-portrait-and-arrow-right', frutiger: 'LogOut.svg' },
  'close-circle-linear.svg': { material: 'close', sf: 'xmark-circle', frutiger: 'Sign006.ico' },
  'user-circle-linear.svg': { material: 'account_circle', sf: 'person-crop-circle', frutiger: 'User013.ico' },
  'link-linear.svg': { material: 'link', sf: 'link', frutiger: 'vista-netcenter.webp' },
  'music-note-2-linear.svg': { material: 'graphic_eq', sf: 'waveform', frutiger: 'Media006.ico' },
  'letter-linear.svg': { material: 'mail', sf: 'envelope', frutiger: 'C&M008.ico' },
  'check-circle-linear.svg': { material: 'check_circle', sf: 'checkmark-circle', frutiger: 'Sign008.ico' },
  'lock-password-linear.svg': { material: 'lock', sf: 'lock', frutiger: 'Password.svg' },
  'key-linear.svg': { material: 'key', sf: 'key', frutiger: 'Passkey.svg' },
  'shield-check-linear.svg': { material: 'verified_user', sf: 'checkmark-shield', frutiger: 'Authenticator.svg' },
});

const CUSTOMIZATION_THEME_ICON = Object.freeze({
  material: 'palette', sf: 'paintpalette', frutiger: 'vista-personalization.webp',
});

const PAGE_NAV_THEME_ICON_MAP = Object.freeze({
  home: Object.freeze({ material: 'home', sf: 'house', frutiger: 'Home.svg' }),
  music: Object.freeze({ material: 'music_note', sf: 'music-note', frutiger: 'Media006.ico' }),
  games: Object.freeze({ material: 'sports_esports', sf: 'gamecontroller', frutiger: 'vista-gamepad.webp' }),
  movies: Object.freeze({ material: 'movie', sf: 'film', frutiger: 'vista-movie.webp' }),
});
const MUSIC_NAV_THEME_ICON_MAP = Object.freeze({
  home: PAGE_NAV_THEME_ICON_MAP.home,
  new: Object.freeze({ material: 'auto_awesome', sf: 'sparkles', frutiger: 'New.svg' }),
  radio: Object.freeze({ material: 'radio', sf: 'dot.radiowaves.left.and.right', frutiger: 'Radio.svg' }),
  pins: Object.freeze({ material: 'push_pin', sf: 'pin', frutiger: 'Pin.svg' }),
  playlists: Object.freeze({ material: 'queue_music', sf: 'music-note-list', frutiger: 'Playlist.svg' }),
  library: Object.freeze({ material: 'library_music', sf: 'books.vertical', frutiger: 'vista-book-3.webp' }),
});

const customDropdowns = new Map();
let customDropdownObserver = null;
let customDropdownId = 0;
let sfSymbolsLoad = null;
let materialSymbolsLoad = null;
const MATERIAL_SYMBOLS_URL = 'https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,400,0..1,-50..200&display=block';
const SF_SYMBOLS_URL = 'https://cdn.jsdelivr.net/gh/technonyte00/sf-symbols@main/icons.js';

function loadStyleOnce(id, href) {
  if (document.getElementById(id)) return;
  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = href;
  document.head.append(link);
}

function ensureMaterialSymbols() {
  if (document.documentElement.dataset.hsoMaterialSymbols === 'ready') return Promise.resolve(true);
  if (materialSymbolsLoad) return materialSymbolsLoad;
  const addPreconnect = (id, href, crossOrigin = false) => {
    if (document.getElementById(id)) return;
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'preconnect';
    link.href = href;
    if (crossOrigin) link.crossOrigin = 'anonymous';
    document.head.append(link);
  };
  addPreconnect('hso-material-symbols-preconnect', 'https://fonts.googleapis.com');
  addPreconnect('hso-material-symbols-font-preconnect', 'https://fonts.gstatic.com', true);
  const link = document.getElementById('hso-material-symbols-font') || document.createElement('link');
  materialSymbolsLoad = new Promise((resolve) => {
    const sample = 'account_circle auto_awesome check_circle close home key link lock logout mail movie music_note push_pin queue_music radio settings sports_esports verified_user';
    let settled = false;
    const fail = (error) => {
      if (settled) return;
      settled = true;
      console.warn('[HSoCrack] Material Symbols Outlined unavailable; keeping the local SVG icons visible:', error);
      document.documentElement.dataset.hsoMaterialSymbols = 'unavailable';
      link.remove();
      materialSymbolsLoad = null;
      resolve(false);
    };
    const verifyFont = async () => {
      try {
        if (document.fonts?.load) {
          const faces = await document.fonts.load('400 22px "Material Symbols Outlined"', sample);
          await document.fonts.ready;
          if (!faces.length || !document.fonts.check('400 22px "Material Symbols Outlined"', sample)) {
            throw new Error('The requested Material Symbols Outlined glyph subset did not load.');
          }
        }
        if (settled) return;
        settled = true;
        link.dataset.hsoLoaded = 'true';
        document.documentElement.dataset.hsoMaterialSymbols = 'ready';
        resolve(true);
      } catch (error) {
        fail(error);
      }
    };
    if (link.dataset.hsoLoaded === 'true') {
      void verifyFont();
      return;
    }
    link.rel = 'stylesheet';
    link.href = MATERIAL_SYMBOLS_URL;
    link.onload = () => { void verifyFont(); };
    link.onerror = () => fail(new Error('Google Fonts stylesheet request failed.'));
    if (!link.isConnected) {
      link.id = 'hso-material-symbols-font';
      document.head.append(link);
    }
  });
  return materialSymbolsLoad;
}

function ensureSfSymbols() {
  if (customElements.get('sf-sym')) return Promise.resolve();
  if (sfSymbolsLoad) return sfSymbolsLoad;
  sfSymbolsLoad = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SF_SYMBOLS_URL;
    script.async = true;
    script.onload = () => {
      if (!customElements.get('sf-sym')) {
        sfSymbolsLoad = null;
        reject(new Error('SF Symbols loaded without registering the sf-sym component.'));
        return;
      }
      resolve();
    };
    script.onerror = () => {
      sfSymbolsLoad = null;
      reject(new Error('SF Symbols could not be loaded from jsDelivr.'));
    };
    document.head.append(script);
  });
  return sfSymbolsLoad;
}

function applyPageNavigationThemeIcons({ material, materialReady, frutiger, liquid }) {
  const sfReady = customElements.get('sf-sym');
  if (liquid && !sfReady) {
    void ensureSfSymbols().then(() => {
      if (document.body?.dataset.hsoTheme === 'liquid-glass') applyThemeIcons();
    }).catch((error) => console.warn('[HSoCrack] SF Symbols unavailable:', error));
  }

  const applyIcon = (wrapper, descriptor) => {
    if (!descriptor) return;
    const fallback = wrapper.querySelector('svg');
    wrapper.querySelector('[data-hso-page-theme-icon]')?.remove();
    if (fallback) fallback.hidden = false;

    let replacement = null;
    if (material && materialReady) {
      replacement = document.createElement('span');
      replacement.className = 'hso-page-theme-icon material-symbols-outlined';
      replacement.textContent = descriptor.material;
      Object.assign(replacement.style, {
        fontFamily: '"Material Symbols Outlined"',
        fontFeatureSettings: '"liga"',
        fontVariantLigatures: 'common-ligatures',
        fontVariationSettings: '"FILL" 0',
        fontWeight: '400',
        fontOpticalSizing: 'auto',
        whiteSpace: 'nowrap',
      });
    } else if (liquid && sfReady) {
      replacement = document.createElement('sf-sym');
      replacement.setAttribute('name', descriptor.sf);
      replacement.className = 'hso-page-theme-icon hso-sf-symbol';
    } else if (frutiger) {
      replacement = document.createElement('img');
      replacement.src = '/assets/web/frutiger_aero_icons/' + descriptor.frutiger;
      replacement.alt = '';
      replacement.className = 'hso-page-theme-icon hso-frutiger-icon';
      replacement.addEventListener('error', () => {
        replacement.remove();
        if (fallback) fallback.hidden = false;
      }, { once: true });
    }

    if (replacement) {
      replacement.dataset.hsoPageThemeIcon = 'true';
      replacement.setAttribute('aria-hidden', 'true');
      if (fallback) fallback.hidden = true;
      wrapper.append(replacement);
    }
  };

  for (const wrapper of document.querySelectorAll('.hso-page-link-icon')) {
    const page = wrapper.closest('[data-hso-page-link]')?.dataset.hsoPageLink;
    applyIcon(wrapper, PAGE_NAV_THEME_ICON_MAP[page]);
  }
  for (const wrapper of document.querySelectorAll('.hso-music-nav-icon')) {
    const route = wrapper.closest('[data-music-route]')?.dataset.musicRoute;
    applyIcon(wrapper, MUSIC_NAV_THEME_ICON_MAP[route]);
  }
}
function applyThemeIcons() {
  const theme = document.body?.dataset.hsoTheme || 'liquid-glass';
  const material = theme === 'material-3' || theme === 'material-3-glass';
  const frutiger = theme === 'frutiger-aero';
  const liquid = theme === 'liquid-glass';
  const materialReady = document.documentElement.dataset.hsoMaterialSymbols === 'ready';
  if (material && !materialReady) {
    void ensureMaterialSymbols().then((ready) => {
      const activeTheme = document.body?.dataset.hsoTheme;
      if (ready && (activeTheme === 'material-3' || activeTheme === 'material-3-glass')) applyThemeIcons();
    });
  }
  if (liquid && !customElements.get('sf-sym')) {
    void ensureSfSymbols().then(() => {
      if (document.body?.dataset.hsoTheme === 'liquid-glass') applyThemeIcons();
    }).catch((error) => console.warn('[HSoCrack] SF Symbols unavailable:', error));
  }
  const candidates = [...document.querySelectorAll('img[src*="/icons/"],img[src^="icons/"]')];
  for (const image of candidates) {
    const key = image.getAttribute('src').split('/').pop();
    if (!THEME_ICON_MAP[key]) continue;
    const node = document.createElement('span');
    node.dataset.hsoIconKey = key;
    image.replaceWith(node);
  }
  for (const current of [...document.querySelectorAll('[data-hso-icon-key]')]) {
    const key = current.dataset.hsoIconKey;
    const descriptor = key === 'settings-linear.svg' && current.closest('[data-account-tab="customization"]')
      ? CUSTOMIZATION_THEME_ICON : THEME_ICON_MAP[key];
    if (!descriptor) continue;
    let replacement;
    if (material && materialReady) {
      replacement = document.createElement('span');
      replacement.className = 'hso-theme-icon material-symbols-outlined';
      replacement.textContent = descriptor.material;
      replacement.setAttribute('aria-hidden', 'true');
      Object.assign(replacement.style, {
        fontFamily: '"Material Symbols Outlined"',
        fontFeatureSettings: '"liga"',
        fontVariantLigatures: 'common-ligatures',
        fontVariationSettings: '"FILL" 0',
        fontWeight: '400', fontOpticalSizing: 'auto', whiteSpace: 'nowrap',
      });
    } else if (liquid) {
      replacement = document.createElement('sf-sym');
      replacement.setAttribute('name', descriptor.sf);
      replacement.className = 'hso-theme-icon hso-sf-symbol';
    } else if (frutiger && descriptor.frutiger) {
      replacement = document.createElement('img');
      replacement.src = '/assets/web/frutiger_aero_icons/' + descriptor.frutiger;
      replacement.alt = '';
      replacement.className = 'hso-theme-icon hso-frutiger-icon';
    } else {
      replacement = document.createElement('img');
      replacement.src = '/icons/' + key;
      replacement.alt = '';
      replacement.className = 'hso-theme-icon';
    }
    Object.assign(replacement.style, {
      width: frutiger ? '22px' : '20px', height: frutiger ? '22px' : '20px',
      flex: frutiger ? '0 0 22px' : '0 0 20px',
      display: replacement.tagName === 'IMG' ? 'block' : 'inline-flex',
      alignItems: 'center', justifyContent: 'center', objectFit: 'contain',
      fontSize: '20px', lineHeight: '1', verticalAlign: 'middle',
    });
    replacement.dataset.hsoIconKey = key;
    current.replaceWith(replacement);
  }
  applyPageNavigationThemeIcons({ material, materialReady, frutiger, liquid });
}

window.addEventListener('hso:pagechange', () => {
  window.requestAnimationFrame?.(() => applyThemeIcons());
});

function getSelectLabel(select) {
  const label = select.closest('label');
  const ownText = label ? [...label.childNodes]
    .filter((node) => node.nodeType === Node.TEXT_NODE)
    .map((node) => node.textContent.trim()).filter(Boolean).join(' ') : '';
  return ownText || (select.id === 'hso-background-effect' ? 'Background' : select.id === 'hso-site-font' ? 'Site font' : 'Select an option');
}

function selectedOptionLabel(select) {
  return select.selectedOptions?.[0]?.textContent?.trim() || 'Choose…';
}

function closeCustomDropdown(state) {
  if (!state?.wrapper.classList.contains('is-open')) return;
  state.wrapper.classList.remove('is-open');
  state.menu.classList.remove('is-open');
  state.trigger.setAttribute('aria-expanded', 'false');
  state.menu.hidden = true;
  if (state.previewFrame) {
    window.cancelAnimationFrame?.(state.previewFrame);
    state.previewFrame = 0;
  }
  if (state.previewCleanup) state.previewCleanup();
  state.previewCleanup = null;
}

function closeOtherCustomDropdowns(except) {
  for (const state of customDropdowns.values()) if (state !== except) closeCustomDropdown(state);
}

function positionCustomDropdown(state) {
  if (!state?.wrapper.classList.contains('is-open') || state.menu.hidden) return;
  const rect = state.trigger.getBoundingClientRect();
  if (rect.bottom < 0 || rect.top > window.innerHeight) { closeCustomDropdown(state); return; }
  const maxWidth = Math.max(180, window.innerWidth - 16);
  const preferredWidth = state.selectType === 'background' ? 392 : state.selectType === 'font' ? 376 : 320;
  const width = Math.min(Math.max(rect.width, preferredWidth), maxWidth, 440);
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
  state.menu.style.width = width + 'px';
  state.menu.style.left = left + 'px';
  const naturalHeight = Math.min(Math.max(state.menu.scrollHeight, 220), 620);
  const spaceAbove = Math.max(0, rect.top - 12);
  const spaceBelow = Math.max(0, window.innerHeight - rect.bottom - 12);
  const openAbove = spaceBelow < Math.min(naturalHeight, 360) && spaceAbove > spaceBelow;
  const availableSpace = openAbove ? spaceAbove : spaceBelow;
  const maxHeight = Math.max(140, Math.min(620, availableSpace || naturalHeight));
  const menuHeight = Math.min(naturalHeight, maxHeight);
  state.menu.dataset.side = openAbove ? 'above' : 'below';
  state.menu.style.maxHeight = maxHeight + 'px';
  state.menu.style.top = openAbove
    ? Math.max(8, rect.top - menuHeight - 8) + 'px'
    : Math.max(8, Math.min(window.innerHeight - menuHeight - 8, rect.bottom + 8)) + 'px';
}

function repositionOpenCustomDropdowns() {
  for (const state of customDropdowns.values()) positionCustomDropdown(state);
}

function fontFamilyForPreview(value) {
  if (value === 'system') return 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  return '"' + value.replace(/["\\]/g, '') + '", ' + SITE_FONT_FALLBACK;
}

async function ensureSiteFontLoaded(siteFont) {
  if (siteFont === 'system' || loadedSiteFonts.has(siteFont)) return true;
  const pending = pendingSiteFonts.get(siteFont);
  if (pending) return pending;
  const font = availableSiteFonts.get(siteFont);
  if (!font) return false;
  const face = new FontFace(siteFont, 'url("' + FONT_CDN_ORIGIN + encodeURI(font.urlPath.replace(/["\\]/g, '')) + '")',
    { style: 'normal', weight: '400', display: 'swap' });
  const loading = face.load().then((loadedFace) => {
    document.fonts.add(loadedFace);
    loadedSiteFonts.add(siteFont);
    return true;
  }).finally(() => pendingSiteFonts.delete(siteFont));
  pendingSiteFonts.set(siteFont, loading);
  return loading;
}

function updateDropdownPreview(state, value) {
  if (state.selectType !== 'background' || !state.previewStage) return;
  const { previewStage, wrapper } = state;
  state.previewValue = value;
  if (state.previewFrame) {
    window.cancelAnimationFrame?.(state.previewFrame);
    state.previewFrame = 0;
  }
  if (state.previewCleanup) state.previewCleanup();
  state.previewCleanup = null;
  previewStage.replaceChildren();
  previewStage.dataset.previewBackground = value;
  const mountLivePreview = () => {
    try {
      const cleanup = window.HSoBackgroundPreviews.mount(previewStage, value);
      state.previewCleanup = typeof cleanup === 'function' ? cleanup : null;
    } catch { previewStage.dataset.previewError = 'true'; }
  };
  if (window.HSoBackgroundPreviews?.mount) mountLivePreview();
  else {
    previewStage.dataset.previewLoading = 'true';
    let attempts = 0;
    const retryMount = () => {
      if (!wrapper.classList.contains('is-open') || state.previewValue !== value) {
        state.previewFrame = 0; return;
      }
      if (window.HSoBackgroundPreviews?.mount) {
        delete previewStage.dataset.previewLoading;
        mountLivePreview(); state.previewFrame = 0; return;
      }
      if (attempts++ < 90) state.previewFrame = window.requestAnimationFrame(retryMount);
      else { state.previewFrame = 0; previewStage.dataset.previewError = 'true'; }
    };
    state.previewFrame = window.requestAnimationFrame(retryMount);
  }
}

function refreshCustomDropdown(state) {
  const { select, triggerValue, options, previewStage, selectType } = state;
  triggerValue.textContent = selectedOptionLabel(select);
  state.trigger.setAttribute('aria-label', state.label + ', current value ' + selectedOptionLabel(select));
  options.replaceChildren();
  state.fontPreviewObserver?.disconnect();
  for (const option of [...select.options]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'hso-select-option';
    button.setAttribute('role', 'option');
    button.dataset.value = option.value;
    button.setAttribute('aria-selected', String(option.value === select.value));
    const copy = document.createElement('span');
    copy.className = 'hso-select-option-copy';
    const title = document.createElement('span');
    title.className = 'hso-select-option-title';
    title.textContent = option.textContent;
    copy.append(title);
    let sample = null;
    if (selectType === 'font') {
      sample = document.createElement('span');
      sample.className = 'hso-select-option-sample';
      sample.textContent = 'Aa 123';
      sample.dataset.fontFamily = option.value;
      sample.style.setProperty('--hso-preview-font', fontFamilyForPreview(option.value));
    }
    const trailing = document.createElement('span');
    trailing.className = 'hso-select-option-trailing';
    if (sample) trailing.append(sample);
    const check = document.createElement('span');
    check.className = 'hso-select-option-check';
    check.setAttribute('aria-hidden', 'true');
    check.textContent = '✓';
    trailing.append(check);
    button.append(copy, trailing);
    const previewOption = () => {
      if (selectType === 'background') updateDropdownPreview(state, option.value);
      if (sample && option.value !== 'system') {
        void ensureSiteFontLoaded(option.value).then((loaded) => {
          if (loaded && sample.isConnected) {
            sample.style.setProperty('--hso-preview-font', fontFamilyForPreview(option.value));
            sample.dataset.fontLoaded = 'true';
          }
        }).catch(() => { sample.dataset.fontError = 'true'; });
      }
    };
    button.addEventListener('pointerenter', previewOption);
    button.addEventListener('focus', previewOption);
    button.addEventListener('click', () => {
      select.value = option.value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      closeCustomDropdown(state);
      state.trigger.focus();
    });
    options.append(button);
    if (sample && option.value === 'system') sample.dataset.fontLoaded = 'true';
    if (sample && state.fontPreviewObserver) state.fontPreviewObserver.observe(sample);
  }
  if (previewStage && state.wrapper.classList.contains('is-open')) updateDropdownPreview(state, select.value);
}

function initializeCustomDropdown(select) {
  if (!(select instanceof HTMLSelectElement) || select.dataset.hsoCustomDropdown === 'true') return;
  const labelElement = select.closest('label');
  const label = getSelectLabel(select);
  const selectType = select.id === 'hso-background-effect' ? 'background'
    : select.id === 'hso-site-font' ? 'font' : 'generic';
  const wrapper = document.createElement('div');
  wrapper.className = 'hso-select-wrap';
  wrapper.dataset.selectId = select.id || 'hso-select-' + (++customDropdownId);
  select.insertAdjacentElement('afterend', wrapper);
  wrapper.append(select);
  select.classList.add('hso-native-select');
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');
  select.dataset.hsoCustomDropdown = 'true';

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'hso-select-trigger';
  trigger.setAttribute('role', 'combobox');
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-label', label);
  const listboxId = 'hso-listbox-' + (++customDropdownId);
  trigger.setAttribute('aria-controls', listboxId);
  const triggerValue = document.createElement('span');
  triggerValue.className = 'hso-select-trigger-value';
  const arrow = document.createElement('span');
  arrow.className = 'hso-select-chevron';
  arrow.setAttribute('aria-hidden', 'true');
  trigger.append(triggerValue, arrow);

  const menu = document.createElement('div');
  menu.className = 'hso-select-menu hso-select-menu--' + selectType;
  menu.setAttribute('role', 'presentation');
  menu.hidden = true;
  let previewStage = null;
  if (selectType === 'background') {
    previewStage = document.createElement('div');
    previewStage.className = 'hso-select-preview-stage';
    previewStage.setAttribute('aria-hidden', 'true');
    menu.append(previewStage);
  }
  const options = document.createElement('div');
  options.className = 'hso-select-options';
  options.id = listboxId;
  options.setAttribute('role', 'listbox');
  options.setAttribute('aria-label', label);
  menu.append(options);
  menu.dataset.selectId = wrapper.dataset.selectId;
  wrapper.append(trigger);
  labelElement?.addEventListener('click', (event) => {
    if (!wrapper.contains(event.target)) event.preventDefault();
  });
  document.body.append(menu);
  const state = {
    select, label, wrapper, trigger, triggerValue, menu, options,
    previewStage, selectType,
    previewCleanup: null, previewFrame: 0, previewValue: select.value,
    fontPreviewObserver: null,
  };
  if (selectType === 'font' && 'IntersectionObserver' in window) {
    state.fontPreviewObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const sample = entry.target;
        state.fontPreviewObserver.unobserve(sample);
        const family = sample.dataset.fontFamily;
        if (!family || family === 'system') continue;
        void ensureSiteFontLoaded(family).then((loaded) => {
          if (!loaded || !sample.isConnected) return;
          sample.style.setProperty('--hso-preview-font', fontFamilyForPreview(family));
          sample.dataset.fontLoaded = 'true';
        }).catch(() => { sample.dataset.fontError = 'true'; });
      }
    }, { root: options, rootMargin: '44px 0px', threshold: 0.05 });
  }
  customDropdowns.set(select, state);
  refreshCustomDropdown(state);
  trigger.addEventListener('click', () => {
    if (wrapper.classList.contains('is-open')) { closeCustomDropdown(state); return; }
    closeOtherCustomDropdowns(state);
    wrapper.classList.add('is-open');
    menu.hidden = false;
    menu.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');
    refreshCustomDropdown(state);
    positionCustomDropdown(state);
  });
  trigger.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!wrapper.classList.contains('is-open')) trigger.click();
      const visible = [...options.querySelectorAll('[role="option"]')];
      const selected = visible.findIndex((item) => item.dataset.value === select.value);
      visible[Math.max(0, selected)]?.focus();
    } else if (event.key === 'Escape') closeCustomDropdown(state);
  });
  menu.addEventListener('keydown', (event) => {
    const items = [...options.querySelectorAll('[role="option"]')];
    const current = items.indexOf(document.activeElement);
    let next = current;
    if (event.key === 'ArrowDown') next = Math.min(items.length - 1, current + 1);
    else if (event.key === 'ArrowUp') next = Math.max(0, current - 1);
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = items.length - 1;
    else if (event.key === 'Escape') { event.preventDefault(); closeCustomDropdown(state); trigger.focus(); return; }
    else return;
    event.preventDefault();
    items[next]?.focus();
  });
  select.addEventListener('change', () => refreshCustomDropdown(state));
}

function initializeAllCustomDropdowns(root = document) {
  root.querySelectorAll?.('select').forEach(initializeCustomDropdown);
}

function observeCustomDropdowns() {
  initializeAllCustomDropdowns();
  if (customDropdownObserver || !document.body) return;
  customDropdownObserver = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.nodeType !== Node.ELEMENT_NODE) continue;
        if (node.matches?.('select')) initializeCustomDropdown(node);
        initializeAllCustomDropdowns(node);
      }
    }
  });
  customDropdownObserver.observe(document.body, { childList: true, subtree: true });
  document.addEventListener('pointerdown', (event) => {
    for (const state of customDropdowns.values()) {
      if (!state.wrapper.contains(event.target) && !state.menu.contains(event.target)) closeCustomDropdown(state);
    }
  });
  window.addEventListener('resize', repositionOpenCustomDropdowns, { passive: true });
  document.addEventListener('scroll', repositionOpenCustomDropdowns, { capture: true, passive: true });
}


function selectAccountSection(name, moveFocus = false) {
  for (const tab of tabs) {
    const selected = tab.dataset.accountTab === name;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
  }
  for (const panel of panels) {
    const selected = panel.dataset.accountPanel === name;
    panel.hidden = !selected;
    if (selected) panel.scrollTop = 0;
  }

  // All four sections share one scroll container. Reset it on every tab
  // change so a long previous section cannot hide the top of the next one.
  const content = overlay?.querySelector('.account-modal-content');
  if (content) content.scrollTop = 0;

  if (moveFocus) tabs.find((tab) => tab.dataset.accountTab === name)?.focus();
}

function positionAvatarMenu() {
  if (!avatarMenu || !avatarTrigger || !avatarMenu.classList.contains('hso-account-popover')) return;
  const anchor = avatarTrigger.getBoundingClientRect();
  const gutter = 16;
  const width = Math.max(240, Math.min(360, window.innerWidth - gutter * 2));
  avatarMenu.style.width = width + 'px';
  const left = Math.max(gutter, Math.min(anchor.right - width, window.innerWidth - width - gutter));
  avatarMenu.style.left = left + 'px';
  const height = Math.min(avatarMenu.scrollHeight || 320, window.innerHeight - gutter * 2);
  const below = window.innerHeight - anchor.bottom - gutter;
  avatarMenu.style.top = below >= Math.min(height, 240)
    ? anchor.bottom + 12 + 'px'
    : Math.max(gutter, anchor.top - height - 12) + 'px';
}

function setAvatarMenuOpen(open) {
  if (!avatarAccount || !avatarTrigger || !avatarMenu) return;
  avatarAccount.classList.toggle('is-open', open);
  avatarAccount.dataset.open = String(open);
  avatarTrigger.setAttribute('aria-expanded', String(open));
  avatarMenu.classList.toggle('is-open', open);
  avatarMenu.setAttribute('aria-hidden', String(!open));
  if (open) {
    positionAvatarMenu();
    window.requestAnimationFrame?.(positionAvatarMenu);
  }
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
  closeWallpaperOverlay({ immediate: true });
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
  if (avatarAccount && !avatarAccount.contains(event.target) && !avatarMenu?.contains(event.target)) {
    setAvatarMenuOpen(false);
  }
});
window.addEventListener('resize', () => {
  if (avatarMenu?.classList.contains('is-open')) positionAvatarMenu();

}, { passive: true });
document.addEventListener('scroll', () => {
  if (avatarMenu?.classList.contains('is-open')) positionAvatarMenu();
}, { capture: true, passive: true });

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
    if (wallpaperOverlay && !wallpaperOverlay.hidden) {
      event.preventDefault();
      closeWallpaperOverlay();
      wallpaperButton?.focus();
    } else if (overlay && !overlay.hidden) {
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
  if (wallpaperOverlay && !wallpaperOverlay.hidden) {
    const wallpaperFocusable = [...wallpaperOverlay.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),[tabindex="0"]')];
    if (wallpaperFocusable.length) {
      const firstWallpaperControl = wallpaperFocusable[0];
      const lastWallpaperControl = wallpaperFocusable[wallpaperFocusable.length - 1];
      if (event.shiftKey && document.activeElement === firstWallpaperControl) {
        event.preventDefault();
        lastWallpaperControl.focus();
      } else if (!event.shiftKey && document.activeElement === lastWallpaperControl) {
        event.preventDefault();
        firstWallpaperControl.focus();
      }
    }
    return;
  }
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


function normalizeLiquidGlassSettings(value) {
  const source = value && typeof value === 'object' ? value : {};
  const bounded = (key, min, max) => {
    const numeric = Number(source[key]);
    return Number.isFinite(numeric) ? Math.min(max, Math.max(min, numeric)) : DEFAULT_LIQUID_GLASS[key];
  };
  return {
    material: LIQUID_GLASS_MATERIALS.has(source.material) ? source.material : DEFAULT_LIQUID_GLASS.material,
    transparency: bounded('transparency', 0, 100),
    refraction: bounded('refraction', 0, 24),
    frost: bounded('frost', 0, 12),
    dispersion: bounded('dispersion', 0, 0.08),
    specular: bounded('specular', 0, 100),
    lightAngle: bounded('lightAngle', -180, 180),
    cornerRadius: bounded('cornerRadius', 12, 40),
    spring: bounded('spring', 0, 100),
    reduceMotion: source.reduceMotion === true,
    reduceTransparency: source.reduceTransparency === true,
    increaseContrast: source.increaseContrast === true,
  };
}

function readAppearance() {
  try {
    const stored = JSON.parse(window.localStorage.getItem(APPEARANCE_STORAGE_KEY) || '{}');
    const next = { ...DEFAULT_APPEARANCE, liquidGlass: { ...DEFAULT_LIQUID_GLASS } };
    if (ALLOWED_THEMES.has(stored.theme)) next.theme = stored.theme;
    if (typeof stored.backgroundColor === 'string' && /^#[0-9a-f]{6}$/i.test(stored.backgroundColor)) {
      next.backgroundColor = stored.backgroundColor;
    }
    const savedColors = Array.isArray(stored.backgroundColors)
      ? stored.backgroundColors.filter((color) => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)).slice(0, 8)
      : [next.backgroundColor];
    next.backgroundColors = savedColors.length ? savedColors : [next.backgroundColor];
    next.backgroundColor = next.backgroundColors[0];
    if (ALLOWED_BACKGROUNDS.has(stored.backgroundEffect)) next.backgroundEffect = stored.backgroundEffect;
    if (typeof stored.wallpaper === 'string' && ALLOWED_WALLPAPERS.has(stored.wallpaper)) next.wallpaper = stored.wallpaper;
    if (typeof stored.siteFont === 'string' && /^[A-Za-z0-9 ._()'-]{1,80}$/.test(stored.siteFont)) next.siteFont = stored.siteFont;
    next.animatedAlbumCovers = stored.animatedAlbumCovers === true;
    next.liquidGlass = normalizeLiquidGlassSettings(stored.liquidGlass);
    return next;
  } catch {
    return { ...DEFAULT_APPEARANCE, liquidGlass: { ...DEFAULT_LIQUID_GLASS } };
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

function renderBackgroundColors() {
  if (!backgroundColorsContainer) return;
  backgroundColorsContainer.replaceChildren();
  const colors = Array.isArray(appearance.backgroundColors) && appearance.backgroundColors.length
    ? appearance.backgroundColors.slice(0, 8)
    : [appearance.backgroundColor || DEFAULT_APPEARANCE.backgroundColor];
  for (let index = 0; index < colors.length; index += 1) {
    const item = document.createElement('div');
    item.className = 'customization-background-color-item';
    const label = document.createElement('label');
    label.className = 'customization-background-color-label';
    label.textContent = 'Color ' + (index + 1);
    const input = document.createElement('input');
    input.className = 'customization-background-color-input';
    input.type = 'color';
    input.value = colors[index];
    input.setAttribute('aria-label', 'Background color ' + (index + 1));
    input.dataset.backgroundColorIndex = String(index);
    input.addEventListener('input', () => {
      const nextColors = [...appearance.backgroundColors];
      nextColors[index] = input.value;
      appearance = { ...appearance, backgroundColors: nextColors, backgroundColor: nextColors[0] };
      applyAppearance({ renderColors: false });
    });
    input.addEventListener('change', saveAppearance);
    item.append(label, input);
    if (colors.length > 1) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'customization-background-color-remove';
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label', 'Remove background color ' + (index + 1));
      remove.addEventListener('click', () => {
        const nextColors = appearance.backgroundColors.filter((_, colorIndex) => colorIndex !== index);
        appearance = { ...appearance, backgroundColors: nextColors, backgroundColor: nextColors[0] };
        applyAppearance();
        saveAppearance();
      });
      item.append(remove);
    }
    backgroundColorsContainer.append(item);
  }
  if (backgroundColorsCount) backgroundColorsCount.textContent = colors.length + ' / 8';
  if (addBackgroundColorButton) {
    addBackgroundColorButton.disabled = colors.length >= 8;
    addBackgroundColorButton.textContent = colors.length >= 8 ? 'Maximum of 8 colors' : 'Add color';
  }
}

const pickBackgroundColorButton = document.getElementById('hso-background-color-pick');
pickBackgroundColorButton?.addEventListener('click', async () => {
  if (!window.EyeDropper) {
    setAppearanceStatus('Screen color picking is not supported in this browser.', 'error');
    return;
  }
  try {
    const result = await new EyeDropper().open();
    const colors = [...appearance.backgroundColors].slice(0, 8);
    if (colors.length >= 8) colors[colors.length - 1] = result.sRGBHex;
    else colors.push(result.sRGBHex);
    appearance = { ...appearance, backgroundColors: colors, backgroundColor: colors[0] };
    applyAppearance();
    saveAppearance();
  } catch (error) {
    if (error?.name !== 'AbortError') setAppearanceStatus('Could not pick a screen color.', 'error');
  }
});

addBackgroundColorButton?.addEventListener('click', () => {
  const colors = Array.isArray(appearance.backgroundColors) ? appearance.backgroundColors : [appearance.backgroundColor];
  if (colors.length >= 8) return;
  const fallbackColors = ['#6b8ecb', '#65b8c9', '#8c79bd', '#c78d93', '#d5b36c', '#6d9a85', '#8c9eaf'];
  const next = [...colors, fallbackColors[colors.length - 1] || '#6b8ecb'];
  appearance = { ...appearance, backgroundColors: next, backgroundColor: next[0] };
  applyAppearance();
  saveAppearance();
});

function renderLiquidGlassSettings() {
  if (!liquidGlassSettingsPanel) return;
  const settings = normalizeLiquidGlassSettings(appearance.liquidGlass);
  liquidGlassSettingsPanel.hidden = appearance.theme !== 'liquid-glass';
  for (const control of liquidGlassSettingControls) {
    const key = control.dataset.hsoLiquidGlassSetting;
    const value = settings[key];
    if (control.type === 'checkbox') control.checked = Boolean(value);
    else control.value = String(value);
    const output = liquidGlassSettingsPanel.querySelector('[data-hso-liquid-glass-output="' + key + '"]');
    if (!output) continue;
    if (key === 'frost') output.textContent = Number(value).toFixed(1) + ' px';
    else if (key === 'dispersion') output.textContent = Number(value).toFixed(3);
    else if (key === 'lightAngle') output.textContent = Math.round(value) + '°';
    else if (['transparency', 'specular', 'spring'].includes(key)) output.textContent = Math.round(value) + '%';
    else output.textContent = String(Math.round(value));
  }
}

function applyAppearance({ animate = false, renderColors = true } = {}) {
  if (!document.body) return;
  appearance.liquidGlass = normalizeLiquidGlassSettings(appearance.liquidGlass);
  const liquidGlass = appearance.liquidGlass;
  document.body.dataset.hsoTheme = appearance.theme;
  document.body.dataset.hsoLiquidGlassSettings = JSON.stringify(liquidGlass);
  document.body.dataset.hsoLgMaterial = liquidGlass.material;
  document.body.dataset.hsoLgReduceMotion = String(liquidGlass.reduceMotion);
  document.body.dataset.hsoLgReducedTransparency = String(liquidGlass.reduceTransparency);
  document.body.dataset.hsoLgContrast = String(liquidGlass.increaseContrast);
  document.body.style.setProperty('--hso-lg-tint-opacity', String(liquidGlass.transparency / 65));
  document.body.style.setProperty('--hso-lg-frost', liquidGlass.frost + 'px');
  document.body.style.setProperty('--hso-lg-refraction', String(liquidGlass.refraction));
  document.dispatchEvent(new CustomEvent('hso:liquid-glass-settings-change', { detail: { ...liquidGlass } }));
  document.body.dataset.hsoBackground = appearance.backgroundEffect;
  document.body.dataset.hsoAnimatedAlbumCovers = String(Boolean(appearance.animatedAlbumCovers));
  applyThemeIcons();

  document.dispatchEvent(new CustomEvent('hso:background-change', {
    detail: { background: appearance.backgroundEffect },
  }));
  const colors = Array.isArray(appearance.backgroundColors) && appearance.backgroundColors.length
    ? appearance.backgroundColors.filter((color) => /^#[0-9a-f]{6}$/i.test(color)).slice(0, 8)
    : [appearance.backgroundColor || DEFAULT_APPEARANCE.backgroundColor];
  appearance.backgroundColors = colors.length ? colors : [DEFAULT_APPEARANCE.backgroundColor];
  appearance.backgroundColor = appearance.backgroundColors[0];
  const gradientStops = appearance.backgroundColors.map((color, index) => {
    const stop = appearance.backgroundColors.length > 1 ? (index / (appearance.backgroundColors.length - 1) * 100).toFixed(1) : '0';
    return color + ' ' + stop + '%';
  });
  const backgroundGradient = appearance.backgroundColors.length > 1
    ? 'linear-gradient(135deg,' + gradientStops.join(',') + ')'
    : 'linear-gradient(135deg,' + appearance.backgroundColor + ' 0%,' + appearance.backgroundColor + ' 100%)';
  document.body.style.setProperty('--hso-background-color', appearance.backgroundColor);
  document.body.style.setProperty('--hso-background-gradient', backgroundGradient);
  document.body.style.backgroundColor = appearance.backgroundColor;
  document.body.style.backgroundImage = backgroundGradient;
  const hasWallpaper = ALLOWED_WALLPAPERS.has(appearance.wallpaper);
  document.body.dataset.hsoWallpaper = String(hasWallpaper);
  document.body.dataset.hsoWallpaperOverlay = String(hasWallpaper && WALLPAPER_OVERLAY_BACKGROUNDS.has(appearance.backgroundEffect));
  const hasLiveWallpaperOverlay = hasWallpaper && WALLPAPER_OVERLAY_BACKGROUNDS.has(appearance.backgroundEffect);
  heatwaveCanvas?.toggleAttribute('data-dynamic', appearance.backgroundEffect === 'heatwave' && !hasWallpaper);
  backgroundRoot?.toggleAttribute('data-dynamic', appearance.backgroundEffect !== 'heatwave' && (!hasWallpaper || hasLiveWallpaperOverlay));
  if (wallpaperLayer) {
    const wallpaperUrl = hasWallpaper ? WALLPAPER_ASSET_PREFIX + encodeURIComponent(appearance.wallpaper) : '';
    wallpaperLayer.style.setProperty('--hso-wallpaper-image', wallpaperUrl ? 'url("' + wallpaperUrl + '")' : 'none');
  }
  const selectedFont = availableSiteFonts.get(appearance.siteFont);
  document.documentElement.style.setProperty('--hso-site-font',
    selectedFont ? '"' + selectedFont.family.replace(/["\\]/g, '') + '", ' + SITE_FONT_FALLBACK : SITE_FONT_FALLBACK);
  document.body.dataset.hsoCustomBackground = String(
    appearance.backgroundColors.length > 1 || appearance.backgroundColor !== DEFAULT_APPEARANCE.backgroundColor
  );
  if (renderColors) renderBackgroundColors();
  for (const choice of themeChoices) {
    choice.setAttribute('aria-pressed', String(choice.dataset.hsoThemeChoice === appearance.theme));
  }
  if (backgroundEffectSelect) backgroundEffectSelect.value = appearance.backgroundEffect;
  if (siteFontSelect && (appearance.siteFont === 'system' || availableSiteFonts.has(appearance.siteFont))) siteFontSelect.value = appearance.siteFont;
  if (animatedAlbumCoversToggle) animatedAlbumCoversToggle.checked = Boolean(appearance.animatedAlbumCovers);
  renderLiquidGlassSettings();
  for (const state of customDropdowns.values()) refreshCustomDropdown(state);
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

backgroundEffectSelect?.addEventListener('change', () => {
  const backgroundEffect = backgroundEffectSelect.value;
  if (ALLOWED_BACKGROUNDS.has(backgroundEffect)) {
    updateAppearance({ backgroundEffect, wallpaper: WALLPAPER_OVERLAY_BACKGROUNDS.has(backgroundEffect) ? appearance.wallpaper : '' });
  }
});

function updateLiquidGlassSetting(control, persist) {
  const key = control.dataset.hsoLiquidGlassSetting;
  if (!key || !Object.prototype.hasOwnProperty.call(DEFAULT_LIQUID_GLASS, key)) return;
  const value = control.type === 'checkbox' ? control.checked
    : control.tagName === 'SELECT' ? control.value : Number(control.value);
  appearance = {
    ...appearance,
    liquidGlass: normalizeLiquidGlassSettings({ ...appearance.liquidGlass, [key]: value }),
  };
  applyAppearance({ renderColors: false });
  if (persist) saveAppearance();
}

for (const control of liquidGlassSettingControls) {
  control.addEventListener('input', () => updateLiquidGlassSetting(control, false));
  control.addEventListener('change', () => updateLiquidGlassSetting(control, true));
}

function populateWallpaperGallery() {
  if (!wallpaperGrid || wallpaperGrid.dataset.populated === 'true') return;
  wallpaperGrid.dataset.populated = 'true';
  if (wallpaperButton) {
    wallpaperButton.setAttribute('aria-label', 'Open wallpaper gallery');
    wallpaperButton.title = 'Wallpapers';
  }
  WALLPAPER_FILES.forEach((fileName, index) => {
    const choice = document.createElement('button');
    choice.type = 'button';
    choice.className = 'wallpaper-choice';
    choice.dataset.wallpaper = fileName;
    choice.setAttribute('aria-label', 'Select wallpaper ' + (index + 1));
    choice.setAttribute('aria-pressed', String(appearance.wallpaper === fileName));
    const image = document.createElement('img');
    const originalUrl = WALLPAPER_ASSET_PREFIX + encodeURIComponent(fileName);
    const previewName = fileName.replace(/\.[^.]+$/, '.webp');
    image.src = WALLPAPER_PREVIEW_ASSET_PREFIX + encodeURIComponent(previewName);
    image.alt = '';
    image.loading = index < 6 ? 'eager' : 'lazy';
    image.fetchPriority = index < 4 ? 'high' : 'low';
    image.decoding = 'async';
    image.sizes = '(max-width: 560px) 44vw, (max-width: 900px) 30vw, 20vw';
    image.draggable = false;
    image.addEventListener('error', () => {
      if (image.dataset.originalFallback === 'true') return;
      image.dataset.originalFallback = 'true';
      image.src = originalUrl;
    }, { once: true });
    const selected = document.createElement('span');
    selected.className = 'wallpaper-choice-selected';
    selected.setAttribute('aria-hidden', 'true');
    selected.textContent = '✓';
    choice.append(image, selected);
    choice.addEventListener('click', () => {
      if (!ALLOWED_WALLPAPERS.has(fileName)) return;
      updateAppearance({ wallpaper: fileName });
      for (const item of wallpaperGrid.querySelectorAll('.wallpaper-choice')) {
        item.setAttribute('aria-pressed', String(item.dataset.wallpaper === fileName));
      }
      closeWallpaperOverlay();
      wallpaperButton?.focus();
    });
    wallpaperGrid.append(choice);
  });
}

let wallpaperCloseTimer = null;
function openWallpaperOverlay() {
  if (!wallpaperOverlay || !wallpaperModal || overlay?.hidden || wallpaperOverlay.classList.contains('is-open')) return;
  for (const state of customDropdowns.values()) closeCustomDropdown(state);
  populateWallpaperGallery();
  if (wallpaperCloseTimer !== null) { window.clearTimeout(wallpaperCloseTimer); wallpaperCloseTimer = null; }
  const accountWidth = modal?.getBoundingClientRect().width || Math.min(1080, window.innerWidth - 56);
  wallpaperModal.style.width = Math.max(0, Math.min(window.innerWidth - 24, accountWidth * .95)) + 'px';
  wallpaperOverlay.hidden = false;
  wallpaperOverlay.setAttribute('aria-hidden', 'false');
  modal?.classList.add('is-wallpaper-open');
  wallpaperButton?.setAttribute('aria-expanded', 'true');
  const frame = window.requestAnimationFrame?.bind(window) || ((callback) => window.setTimeout(callback, 16));
  frame(() => frame(() => { if (!wallpaperOverlay.hidden) wallpaperOverlay.classList.add('is-open'); }));
  wallpaperCloseButton?.focus();
}

function closeWallpaperOverlay({ immediate = false } = {}) {
  if (!wallpaperOverlay || wallpaperOverlay.hidden) return;
  wallpaperOverlay.classList.remove('is-open');
  wallpaperButton?.setAttribute('aria-expanded', 'false');
  modal?.classList.remove('is-wallpaper-open');
  if (wallpaperCloseTimer !== null) window.clearTimeout(wallpaperCloseTimer);
  const finish = () => {
    wallpaperOverlay.hidden = true;
    wallpaperOverlay.setAttribute('aria-hidden', 'true');
    wallpaperCloseTimer = null;
  };
  if (immediate || window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) finish();
  else wallpaperCloseTimer = window.setTimeout(finish, 240);
}

wallpaperButton?.addEventListener('click', openWallpaperOverlay);
wallpaperCloseButton?.addEventListener('click', () => { closeWallpaperOverlay(); wallpaperButton?.focus(); });
wallpaperOverlay?.addEventListener('click', (event) => {
  if (event.target?.matches?.('[data-wallpaper-close]')) { closeWallpaperOverlay(); wallpaperButton?.focus(); }
});
window.addEventListener('resize', () => {
  if (!wallpaperOverlay?.hidden && wallpaperModal) {
    const accountWidth = modal?.getBoundingClientRect().width || Math.min(1080, window.innerWidth - 56);
    wallpaperModal.style.width = Math.max(0, Math.min(window.innerWidth - 24, accountWidth * .95)) + 'px';
  }
}, { passive: true });

async function selectSiteFont(siteFont) {
  if (siteFont === 'system') { updateAppearance({ siteFont }, { animate: true }); return; }
  if (!availableSiteFonts.has(siteFont)) return;
  try {
    await ensureSiteFontLoaded(siteFont);
    updateAppearance({ siteFont }, { animate: true });
  } catch {
    setAppearanceStatus('That font could not be loaded from your Font CDN. The previous font is still active.', 'error');
  }
}
siteFontSelect?.addEventListener('change', () => selectSiteFont(siteFontSelect.value));
animatedAlbumCoversToggle?.addEventListener('change', () => {
  updateAppearance({ animatedAlbumCovers: animatedAlbumCoversToggle.checked });
});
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
      const dropdown = customDropdowns.get(siteFontSelect); if (dropdown) refreshCustomDropdown(dropdown);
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
observeCustomDropdowns();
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
  document.body.classList.remove('account-overlay-open');
  if (dashboardShell) {
    dashboardShell.inert = false;
    dashboardShell.removeAttribute('aria-hidden');
  }
  overlay?.classList.remove('is-open', 'is-closing');
  closeWallpaperOverlay({ immediate: true });
  for (const state of customDropdowns.values()) closeCustomDropdown(state);
  setAvatarMenuOpen(false);
}, { once: true });
