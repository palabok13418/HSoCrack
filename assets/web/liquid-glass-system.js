import { Surface } from './liquid-glass-components.js';
import { createSpring, engine, reducedMotion } from './liquid-glass.js';

const BODY_SELECTOR = 'body.dashboard-page';
const REDUCED_TRANSPARENCY = window.matchMedia('(prefers-reduced-transparency: reduce)');
const SURFACE_OPTICS = Object.freeze({
  refraction: 14, bezel: 0.68, curvature: 3.8, ior: 1.5,
  chroma: 0.018, blur: 1.15, specular: 0.46, specularWidth: 1.35, lightAngle: -90,
});
const CONTROL_OPTICS = Object.freeze({
  refraction: 6, bezel: 0.82, curvature: 3.2, ior: 1.48,
  chroma: 0, blur: 0.9, specular: 0.42, specularWidth: 1.15, lightAngle: -90,
});
const MODAL_OPTICS = Object.freeze({
  ...SURFACE_OPTICS,
  refraction: 11, chroma: 0.008, blur: 8,
  specular: 0.42, specularWidth: 1.5,
});
const MONEY_JAR_OPTICS = Object.freeze({
  ...SURFACE_OPTICS,
  refraction: 17, bezel: 0.76, curvature: 4.2,
  chroma: 0.028, blur: 1.8, specular: 0.58, specularWidth: 1.65,
});
const LENS_OPTICS = Object.freeze({
  refraction: 9, bezel: 0.82, curvature: 3, ior: 1.5,
  chroma: 0.012, blur: 0.55, specular: 0.58, specularWidth: 1.4, lightAngle: -90,
});
const PANEL_TARGETS = [
  { selector: '#dashboard-topbar', kind: 'chrome', radius: 28, bleed: 12, optics: SURFACE_OPTICS },
  { selector: '.dashboard-card', kind: 'panel', radius: 26, bleed: 10, optics: SURFACE_OPTICS },
  { selector: '#dashboard-money-jar', kind: 'panel', radius: 28, bleed: 14, optics: MONEY_JAR_OPTICS },
  { selector: '#dashboard-account-trigger', kind: 'control', radius: 999, bleed: 8, optics: CONTROL_OPTICS },
  { selector: '#dashboard-account-details', kind: 'popover', radius: 25, bleed: 12, optics: SURFACE_OPTICS },
  { selector: '.account-modal', kind: 'modal', radius: 30, bleed: 12, optics: MODAL_OPTICS },
  { selector: '.wallpaper-modal', kind: 'modal', radius: 25, bleed: 10, optics: SURFACE_OPTICS },
  { selector: '.hso-select-menu', kind: 'menu', radius: 20, bleed: 10, optics: SURFACE_OPTICS },
];
const CONTROL_SELECTOR = [
  'button:not(.account-tab):not(#dashboard-account-trigger):not(.wallpaper-modal-close)',
  '.grades-upload-label', 'a.dashboard-grade-open', 'a.account-footer-button',
  '.customization-theme-choice', '.customization-wallpaper-button', '.wallpaper-choice',
  '.customization-control',
  'input:not([type="checkbox"]):not([type="radio"]):not([type="file"])',
  'select', 'textarea',
].join(',');
const hosts = new Map();
const navStates = new Map();
let observer = null;
let resizeObserver = null;
let syncFrame = 0;
let started = false;
let stopped = false;
let reducedMotionListener = null;
let lastWallpaperState = null;

function isDashboard() {
  return Boolean(document.body?.matches(BODY_SELECTOR));
}
function isLiquidGlass() {
  return document.body?.dataset.hsoTheme === 'liquid-glass';
}
function resolveGlassMode() {
  if (!isLiquidGlass()) return 'alternate';
  if (REDUCED_TRANSPARENCY.matches) return 'reduced';
  const stillWallpaper = document.body.dataset.hsoWallpaper === 'true' &&
    document.body.dataset.hsoWallpaperOverlay !== 'true';
  // Chromium supports the upstream backdrop-filter URL path, which refracts live DOM/canvas
  // backdrops directly. Use the WebGL2 scene renderer only on engines without that path.
  return stillWallpaper || engine === 'blink' ? 'svg' : 'webgl';
}
function setBodyData(name, value) {
  if (document.body && document.body.dataset[name] !== value) document.body.dataset[name] = value;
}
function isRenderable(target) {
  if (!target.isConnected || target.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
  const style = getComputedStyle(target);
  const opacity = Number(style.opacity);
  return style.display !== 'none' && style.visibility !== 'hidden' &&
    (Number.isNaN(opacity) || opacity > 0.01) && target.getClientRects().length > 0;
}
function rememberInline(target, property) {
  return { value: target.style.getPropertyValue(property), priority: target.style.getPropertyPriority(property) };
}
function restoreInline(target, property, saved) {
  if (saved.value) target.style.setProperty(property, saved.value, saved.priority);
  else target.style.removeProperty(property);
}
function wrapDirectTextNodes(target, wrappers = []) {
  for (const node of [...target.childNodes]) {
    if (node.nodeType !== 3 || !node.textContent?.trim()) continue;
    const wrapper = document.createElement('span');
    wrapper.className = 'hso-lg-content';
    target.insertBefore(wrapper, node);
    wrapper.append(node);
    wrappers.push(wrapper);
  }
  return wrappers;
}
function restoreDirectTextNodes(wrappers = []) {
  for (const wrapper of wrappers) {
    const parent = wrapper.parentNode;
    if (!parent) continue;
    while (wrapper.firstChild) parent.insertBefore(wrapper.firstChild, wrapper);
    wrapper.remove();
  }
}
function prepareHost(target, kind, wallpaperActive) {
  const previous = {
    position: rememberInline(target, 'position'),
    isolation: rememberInline(target, 'isolation'),
    kind: target.getAttribute('data-hso-lg-kind'),
    backdrop: target.getAttribute('backdrop'),
    hadClass: target.classList.contains('hso-lg-host'),
    contentWrappers: [],
  };
  const computed = getComputedStyle(target);
  if (computed.position === 'static') target.style.setProperty('position', 'relative');
  if (computed.isolation === 'auto') target.style.setProperty('isolation', 'isolate');
  target.classList.add('hso-lg-host');
  target.setAttribute('data-hso-lg-kind', kind);
  if (wallpaperActive && document.getElementById('hso-wallpaper-layer')) {
    // Large glass panels refract the wallpaper. Small controls use their immediate backdrop
    // instead, so the full wallpaper is not copied into every button and thumbnail.
    target.setAttribute('backdrop', kind === 'control' || kind === 'field' ? 'none' : '#hso-wallpaper-layer');
  } else {
    target.removeAttribute('backdrop');
  }
  wrapDirectTextNodes(target, previous.contentWrappers);
  return previous;
}
function restoreHost(target, previous) {
  if (!target.isConnected) {
    restoreDirectTextNodes(previous.contentWrappers);
    return;
  }
  restoreInline(target, 'position', previous.position);
  restoreInline(target, 'isolation', previous.isolation);
  if (previous.kind === null) target.removeAttribute('data-hso-lg-kind');
  else target.setAttribute('data-hso-lg-kind', previous.kind);
  if (previous.backdrop === null) target.removeAttribute('backdrop');
  else target.setAttribute('backdrop', previous.backdrop);
  if (!previous.hadClass) target.classList.remove('hso-lg-host');
  restoreDirectTextNodes(previous.contentWrappers);
}
function attachSurface(target, spec, key, wallpaperActive) {
  if (hosts.has(target)) return hosts.get(target);
  const previous = prepareHost(target, spec.kind, wallpaperActive);
  let surface;
  try {
    surface = new Surface(target, { owner: target, radius: spec.radius, bleed: spec.bleed, optics: spec.optics });
    surface.attach();
  } catch (error) {
    restoreHost(target, previous);
    console.warn('[HSoCrack] Liquid Glass surface could not attach:', key, error);
    return null;
  }
  const state = { target, surface, previous, kind: spec.kind, key, wallpaperActive };
  hosts.set(target, state);
  resizeObserver?.observe(target);
  return state;
}
function detachSurface(target) {
  const state = hosts.get(target);
  if (!state) return;
  hosts.delete(target);
  state.cleanups?.forEach((cleanup) => cleanup());
  try { state.surface.detach(); }
  catch (error) { console.warn('[HSoCrack] Liquid Glass surface cleanup failed:', error); }
  finally { state.surface.root.remove(); }
  resizeObserver?.unobserve(target);
  restoreHost(target, state.previous);
}
function attachPressFeedback(target) {
  const state = hosts.get(target);
  if (!state || state.pressBound) return;
  state.pressBound = true;
  const spring = createSpring(0, (value) => {
    state.surface.setDelta({ x: 2.2 * value, y: 1.2 * value, w: -4.4 * value, h: -2.4 * value });
  }, { stiffness: 720, damping: 42 });
  const press = () => spring.set(1);
  const release = () => spring.set(0);
  target.addEventListener('pointerdown', press, { passive: true });
  target.addEventListener('pointerup', release, { passive: true });
  target.addEventListener('pointercancel', release, { passive: true });
  target.addEventListener('pointerleave', release, { passive: true });
  target.addEventListener('blur', release, true);
  state.cleanups = [
    () => target.removeEventListener('pointerdown', press),
    () => target.removeEventListener('pointerup', release),
    () => target.removeEventListener('pointercancel', release),
    () => target.removeEventListener('pointerleave', release),
    () => target.removeEventListener('blur', release, true),
    () => spring.stop(),
  ];
}
function selectedRect(nav) {
  const selected = nav.querySelector(':scope > .account-tab[aria-selected="true"]') ||
    nav.querySelector(':scope > .account-tab');
  if (!selected) return null;
  const navRect = nav.getBoundingClientRect();
  const tabRect = selected.getBoundingClientRect();
  return {
    x: tabRect.left - navRect.left - (nav.clientLeft || 0),
    y: tabRect.top - navRect.top - (nav.clientTop || 0),
    w: tabRect.width - nav.clientWidth,
    h: tabRect.height - nav.clientHeight,
  };
}
function moveNavigationLens(nav, immediate = false) {
  const state = navStates.get(nav);
  if (!state) return;
  const next = selectedRect(nav);
  if (!next) return;
  const from = { ...state.rect };
  if (Math.abs(from.x - next.x) < 0.2 && Math.abs(from.y - next.y) < 0.2 &&
      Math.abs(from.w - next.w) < 0.2 && Math.abs(from.h - next.h) < 0.2) return;
  state.spring?.stop();
  state.spring = createSpring(0, (progress) => {
    state.rect = {
      x: from.x + (next.x - from.x) * progress,
      y: from.y + (next.y - from.y) * progress,
      w: from.w + (next.w - from.w) * progress,
      h: from.h + (next.h - from.h) * progress,
    };
    state.surface.setDelta(state.rect);
  }, { stiffness: 560, damping: 38 });
  state.spring.set(1, { immediate });
}
function attachNavigationLens(nav, wallpaperActive) {
  if (navStates.has(nav)) return;
  const tabs = [...nav.querySelectorAll(':scope > .account-tab')];
  if (!tabs.length) return;
  const rect = selectedRect(nav);
  const first = nav.querySelector(':scope > .account-tab[aria-selected="true"]') || tabs[0];
  const previous = prepareHost(nav, 'navigation', wallpaperActive);
  let surface;
  try {
    surface = new Surface(nav, {
      owner: nav, radius: Math.min(15, first.getBoundingClientRect().height / 2),
      bleed: 8, optics: LENS_OPTICS,
    });
    surface.attach();
    surface.setDelta(rect);
  } catch (error) {
    restoreHost(nav, previous);
    console.warn('[HSoCrack] Account navigation lens could not attach:', error);
    return;
  }
  const state = { surface, previous, rect, spring: null, wallpaperActive };
  navStates.set(nav, state);
  resizeObserver?.observe(nav);
  nav.addEventListener('scroll', scheduleSync, { passive: true });
}
function detachNavigationLens(nav) {
  const state = navStates.get(nav);
  if (!state) return;
  navStates.delete(nav);
  state.spring?.stop();
  state.surface.detach();
  state.surface.root.remove();
  resizeObserver?.unobserve(nav);
  nav.removeEventListener('scroll', scheduleSync);
  restoreHost(nav, state.previous);
}
function collect(wallpaperActive) {
  const desired = new Map();
  for (const spec of PANEL_TARGETS) {
    document.querySelectorAll(spec.selector).forEach((target, index) => {
      if (isRenderable(target)) desired.set(target, { ...spec, key: target.id || spec.selector + ':' + index });
    });
  }
  document.querySelectorAll(CONTROL_SELECTOR).forEach((target, index) => {
    if (!isRenderable(target) || target.closest('.account-modal-nav') ||
        target.matches('button[aria-hidden="true"], [data-hso-lg-no-glass]') || desired.has(target)) return;
    const radius = parseFloat(getComputedStyle(target).borderTopLeftRadius) || 12;
    desired.set(target, {
      kind: target.matches('input,select,textarea,.customization-control') ? 'field' : 'control',
      radius: Math.min(radius, target.getBoundingClientRect().height / 2),
      bleed: 6, optics: CONTROL_OPTICS, key: target.id || target.className || 'control-' + index,
    });
  });
  return desired;
}
function syncSurfaces() {
  if (!isDashboard()) return;
  const mode = resolveGlassMode();
  if (isLiquidGlass()) setBodyData('hsoGlassMode', mode);
  else if (document.body.dataset.hsoGlassMode) delete document.body.dataset.hsoGlassMode;

  if (mode !== 'svg') {
    for (const target of [...hosts.keys()]) detachSurface(target);
    for (const nav of [...navStates.keys()]) detachNavigationLens(nav);

    if (mode === 'reduced') {
      setBodyData('hsoGlassStatus', 'reduced-transparency');
      setBodyData('hsoGlassEngine', 'opaque-css');
      delete document.body.dataset.hsoGlassRenderer;
    } else if (mode === 'webgl') {
      setBodyData('hsoGlassEngine', 'ybouane-webgl2-live-canvas');
      if (document.body.dataset.hsoGlassStatus !== 'mounted' &&
          document.body.dataset.hsoGlassStatus !== 'fallback-blur') {
        setBodyData('hsoGlassStatus', 'webgl-pending');
      }
    } else {
      delete document.body.dataset.hsoGlassEngine;
      delete document.body.dataset.hsoGlassStatus;
    }
    return;
  }

  const wallpaperActive = document.body.dataset.hsoWallpaper === 'true' &&
    document.body.dataset.hsoWallpaperOverlay !== 'true';
  const desired = collect(wallpaperActive);
  for (const [target, state] of [...hosts.entries()]) {
    if (!desired.has(target) || state.wallpaperActive !== wallpaperActive) detachSurface(target);
  }
  for (const [target, spec] of desired) {
    const existing = hosts.get(target);
    if (existing) {
      // Buttons may update their labels after the first attach. Keep every direct text node above
      // the decorative surface without changing the control's click target or accessibility name.
      wrapDirectTextNodes(target, existing.previous.contentWrappers);
      continue;
    }
    const state = attachSurface(target, spec, spec.key, wallpaperActive);
    if (state && target.matches('button, a, .grades-upload-label')) attachPressFeedback(target);
  }
  const nav = document.querySelector('.account-modal-nav');
  if (nav && isRenderable(nav)) {
    const existing = navStates.get(nav);
    if (existing && existing.wallpaperActive !== wallpaperActive) detachNavigationLens(nav);
    if (!navStates.has(nav)) attachNavigationLens(nav, wallpaperActive);
    else moveNavigationLens(nav, false);
  } else {
    for (const target of [...navStates.keys()]) detachNavigationLens(target);
  }
  setBodyData('hsoGlassStatus', 'mounted');
  setBodyData('hsoGlassEngine', wallpaperActive ? 'gentpan-svg-displacement' : 'gentpan-chromium-backdrop-refraction');
  delete document.body.dataset.hsoGlassRenderer;
}
function scheduleSync() {
  if (syncFrame || stopped) return;
  syncFrame = window.requestAnimationFrame(() => {
    syncFrame = 0;
    syncSurfaces();
    for (const nav of navStates.keys()) moveNavigationLens(nav, false);
  });
}
function start() {
  if (started || stopped || !isDashboard()) return;
  started = true;
  resizeObserver = new ResizeObserver(scheduleSync);
  observer = new MutationObserver(scheduleSync);
  observer.observe(document.body, {
    subtree: true, childList: true, attributes: true,
    attributeFilter: ['hidden', 'inert', 'class', 'aria-hidden', 'aria-selected', 'aria-expanded', 'data-hso-theme', 'data-hso-wallpaper', 'data-hso-wallpaper-overlay', 'data-hso-background', 'data-hso-glass-mode'],
  });
  window.addEventListener('resize', scheduleSync, { passive: true });
  window.addEventListener('scroll', scheduleSync, { capture: true, passive: true });
  window.visualViewport?.addEventListener('resize', scheduleSync, { passive: true });
  window.visualViewport?.addEventListener('scroll', scheduleSync, { passive: true });
  const onTransparencyChange = () => scheduleSync();
  const onMotionChange = () => scheduleSync();
  REDUCED_TRANSPARENCY.addEventListener?.('change', onTransparencyChange);
  if (REDUCED_TRANSPARENCY.addListener && !REDUCED_TRANSPARENCY.addEventListener) REDUCED_TRANSPARENCY.addListener(onTransparencyChange);
  reducedMotion.addEventListener?.('change', onMotionChange);
  if (reducedMotion.addListener && !reducedMotion.addEventListener) reducedMotion.addListener(onMotionChange);
  reducedMotionListener = { onTransparencyChange, onMotionChange };
  syncSurfaces();
  window.HSoLiquidGlass = Object.freeze({
    engine,
    reducedMotion,
    toast: (message, options) => import('./liquid-glass-components.js').then((module) => module.toast(message, options)),
  });
}
function stop() {
  if (stopped) return;
  stopped = true;
  observer?.disconnect();
  resizeObserver?.disconnect();
  if (syncFrame) window.cancelAnimationFrame(syncFrame);
  window.removeEventListener('resize', scheduleSync);
  window.removeEventListener('scroll', scheduleSync, true);
  window.visualViewport?.removeEventListener('resize', scheduleSync);
  window.visualViewport?.removeEventListener('scroll', scheduleSync);
  if (reducedMotionListener) {
    REDUCED_TRANSPARENCY.removeEventListener?.('change', reducedMotionListener.onTransparencyChange);
    REDUCED_TRANSPARENCY.removeListener?.(reducedMotionListener.onTransparencyChange);
    reducedMotion.removeEventListener?.('change', reducedMotionListener.onMotionChange);
    reducedMotion.removeListener?.(reducedMotionListener.onMotionChange);
  }
  for (const target of [...hosts.keys()]) detachSurface(target);
  for (const nav of [...navStates.keys()]) detachNavigationLens(nav);
}
function boot() {
  if (!isDashboard()) return;
  start();
  window.addEventListener('pagehide', stop, { once: true });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
else boot();
