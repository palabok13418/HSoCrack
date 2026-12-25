import { createGlass, createSpring, engine as gentpanEngine } from './liquid-glass.js';
import { createGlassRenderer } from './liquid-glass-webgl-renderer.js';
import { LiquidGlass } from './liquid-glass-webgl.js';
import './liquid-glass-components.js';

const body = document.body;
const reduceTransparency = window.matchMedia?.('(prefers-reduced-transparency: reduce)') || { matches: false };
const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)') || { matches: false };
const surfaces = {
  topbar: { instance: null, pending: null, generation: 0, observer: null, fallback: null, target: null },
  modal: { instance: null, pending: null, generation: 0, observer: null, fallback: null, target: null },
  account: { glass: null, spring: null, target: null },
};
let themeObserver = null;
let overlayObserver = null;
let accountObserver = null;
let started = false;

const YB_CONFIG = {
  topbar: {
    blurAmount: 0.12, refraction: 0.56, chromAberration: 0.035,
    edgeHighlight: 0.14, specular: 0.22, fresnel: 0.76, distortion: 0.004,
    cornerRadius: 26, zRadius: 13, opacity: 0.97, saturation: 0.16,
    tintStrength: 0.055, brightness: 0.015, shadowOpacity: 0.2,
    shadowSpread: 8, shadowOffsetY: 3, bevelMode: 0,
  },
  modal: {
    blurAmount: 0.1, refraction: 0.44, chromAberration: 0.025,
    edgeHighlight: 0.11, specular: 0.18, fresnel: 0.72, distortion: 0.003,
    cornerRadius: 28, zRadius: 15, opacity: 0.98, saturation: 0.12,
    tintStrength: 0.045, brightness: 0.01, shadowOpacity: 0.22,
    shadowSpread: 12, shadowOffsetY: 4, bevelMode: 0,
  },
};
const GENTPAN_ACCOUNT_CONFIG = {
  refraction: 20, bezel: 0.68, curvature: 3.8, radius: 24, ior: 1.5,
  chroma: 0.1, specular: 0.58, specularWidth: 2.2, lightAngle: -125,
  blur: 1.2, mapScale: 0.9, fallback: 'blur(24px) saturate(1.75)',
};

function enabled() {
  return body?.dataset.hsoTheme === 'liquid-glass' && !reduceTransparency.matches;
}
function setSurfaceConfig(element, config) {
  element.dataset.config = JSON.stringify(config);
}

function installSceneObserver(root, glassElement, instance) {
  let frame = 0;
  const changed = new Set();
  const findRootChild = (node) => {
    let current = node?.nodeType === 1 ? node : node?.parentElement;
    while (current && current.parentElement !== root) current = current.parentElement;
    return current?.parentElement === root ? current : null;
  };
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      const owner = findRootChild(record.target);
      if (owner && owner !== glassElement) changed.add(owner);
    }
    if (!changed.size || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      for (const element of changed) {
        instance.capture.invalidateCache(element);
        instance.markChanged(element);
      }
      changed.clear();
    });
  });
  observer.observe(root, {
    childList: true, characterData: true, subtree: true, attributes: true,
    attributeFilter: ['class', 'style', 'hidden', 'aria-hidden', 'aria-selected', 'aria-expanded', 'src'],
  });
  return () => {
    observer.disconnect();
    if (frame) cancelAnimationFrame(frame);
    changed.clear();
  };
}

async function mountYbouaneSurface(kind, root, target) {
  const slot = surfaces[kind];
  if (!target || !root || target.parentElement !== root || slot.instance || slot.pending || slot.fallback || !enabled()) return;
  const generation = ++slot.generation;
  const config = YB_CONFIG[kind];
  slot.target = target;
  setSurfaceConfig(target, config);
  const pending = LiquidGlass.init({ root, glassElements: [target], defaults: config });
  slot.pending = pending;
  try {
    const instance = await pending;
    if (generation !== slot.generation || !enabled() || !target.isConnected) {
      instance.destroy();
      target.removeAttribute('data-config');
      return;
    }
    slot.instance = instance;
    slot.observer = installSceneObserver(root, target, instance);
    body.dataset.hsoGlassRenderer = 'ybouane-webgl+gentpan-svg';
    body.dataset.hsoGlassStatus = 'active';
  } catch (error) {
    if (generation === slot.generation && enabled()) {
      try {
        slot.fallback = createGlass(target, {
          mode: 'backdrop', fit: true, ...GENTPAN_ACCOUNT_CONFIG,
          refraction: kind === 'topbar' ? 14 : 12,
          fallback: kind === 'topbar' ? 'blur(20px) saturate(1.65)' : 'blur(28px) saturate(1.6)',
        });
        body.dataset.hsoGlassRenderer = 'gentpan-svg-fallback';
        body.dataset.hsoGlassStatus = 'fallback';
      } catch (fallbackError) {
        body.dataset.hsoGlassStatus = 'unavailable';
        console.warn('[HSoCrack] Both Liquid Glass renderers failed for this surface.', fallbackError);
      }
      console.warn('[HSoCrack] YB LiquidGlass WebGL engine unavailable; using gentpan Liquid Glass for this surface.', error);
    }
  } finally {
    if (slot.pending === pending) slot.pending = null;
    if (generation !== slot.generation && enabled() && !slot.instance && !slot.fallback) void syncSurface(kind);
  }
}

function unmountSurface(kind) {
  const slot = surfaces[kind];
  slot.generation += 1;
  slot.observer?.();
  slot.observer = null;
  slot.instance?.destroy();
  slot.instance = null;
  slot.fallback?.destroy();
  slot.fallback = null;
  slot.target?.removeAttribute('data-config');
  slot.target = null;
  if (!surfaces.topbar.instance && !surfaces.modal.instance && !surfaces.topbar.fallback && !surfaces.modal.fallback) {
    delete body.dataset.hsoGlassRenderer;
    delete body.dataset.hsoGlassStatus;
  }
}

function syncSurface(kind) {
  if (!enabled()) {
    unmountSurface(kind);
    return Promise.resolve();
  }
  if (kind === 'topbar') {
    return mountYbouaneSurface('topbar', document.querySelector('.dashboard-shell'), document.getElementById('dashboard-topbar'));
  }
  const overlay = document.getElementById('manage-account-overlay');
  const target = overlay?.querySelector('.account-modal');
  const open = Boolean(overlay && !overlay.hidden && overlay.classList.contains('is-open'));
  if (!open) {
    unmountSurface('modal');
    return Promise.resolve();
  }
  return mountYbouaneSurface('modal', overlay, target);
}

function syncAccountGlass() {
  if (!enabled()) {
    unmountAccountGlass();
    return;
  }
  const target = document.getElementById('dashboard-account-details');
  if (!target) return;
  if (!surfaces.account.glass) {
    surfaces.account.target = target;
    surfaces.account.glass = createGlass(target, {
      mode: 'backdrop', fit: true, ...GENTPAN_ACCOUNT_CONFIG, refraction: 0,
    });
    surfaces.account.spring = createSpring(0, (progress) => {
      surfaces.account.glass?.update({ refraction: GENTPAN_ACCOUNT_CONFIG.refraction * progress });
    }, { stiffness: 480, damping: 36, mass: 1 });
    body.dataset.hsoGlassRenderer = body.dataset.hsoGlassRenderer || (gentpanEngine === 'blink' ? 'gentpan-svg' : 'gentpan-css-fallback');
  }
  updateAccountGlass();
}

function updateAccountGlass() {
  const open = document.getElementById('dashboard-account')?.dataset.open === 'true';
  const progress = open ? 1 : 0;
  if (reduceMotion.matches) surfaces.account.glass?.update({ refraction: GENTPAN_ACCOUNT_CONFIG.refraction * progress });
  else surfaces.account.spring?.set(progress);
}
function unmountAccountGlass() {
  surfaces.account.spring?.stop();
  surfaces.account.spring = null;
  surfaces.account.glass?.destroy();
  surfaces.account.glass = null;
  surfaces.account.target = null;
}

function syncAll() {
  if (!enabled()) {
    unmountSurface('topbar');
    unmountSurface('modal');
    unmountAccountGlass();
    body.dataset.hsoGlassStatus = reduceTransparency.matches && body.dataset.hsoTheme === 'liquid-glass' ? 'reduced-transparency' : 'inactive';
    return;
  }
  void syncSurface('topbar');
  void syncSurface('modal');
  syncAccountGlass();
}

function start() {
  if (started || !body) return;
  started = true;
  window.HSoLiquidGlassEngines = Object.freeze({ LiquidGlass, createGlass, createSpring, createGlassRenderer, gentpanEngine });
  syncAll();

  const overlay = document.getElementById('manage-account-overlay');
  if (overlay) {
    overlayObserver = new MutationObserver(() => { void syncSurface('modal'); });
    overlayObserver.observe(overlay, { attributes: true, attributeFilter: ['class', 'hidden'] });
  }
  const account = document.getElementById('dashboard-account');
  if (account) {
    accountObserver = new MutationObserver(updateAccountGlass);
    accountObserver.observe(account, { attributes: true, attributeFilter: ['class', 'data-open'] });
  }
  themeObserver = new MutationObserver((records) => {
    if (records.some((record) => record.attributeName === 'data-hso-theme')) syncAll();
  });
  themeObserver.observe(body, { attributes: true, attributeFilter: ['data-hso-theme'] });

  if (typeof reduceTransparency.addEventListener === 'function') reduceTransparency.addEventListener('change', syncAll);
  else reduceTransparency.addListener?.(syncAll);

  window.addEventListener('pagehide', () => {
    themeObserver?.disconnect();
    overlayObserver?.disconnect();
    accountObserver?.disconnect();
    reduceTransparency.removeEventListener?.('change', syncAll);
    reduceTransparency.removeListener?.(syncAll);
    unmountSurface('topbar');
    unmountSurface('modal');
    unmountAccountGlass();
    delete window.HSoLiquidGlassEngines;
  }, { once: true });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
else start();
