import React from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import GlassSurface, { GlassLens } from './GlassSurface.jsx';
import './GlassSurface.css';

// Animated backdrops are captured from live canvas/DOM pixels by the WebGL2 scene renderer.
const LIQUID_GLASS_SURFACE_TARGETS = [
  { selector: '#dashboard-topbar', kind: 'chrome', radius: 28, tintOpacity: 0.2, refraction: 1.24, depth: 26, zoom: 1.025, frost: 2.5, saturation: 1.18, brightness: 1.02, shine: 0.82, shadow: 0.4 },
  { selector: '#dashboard-money-jar', kind: 'panel', radius: 28, tintOpacity: 0.25, refraction: 1.28, depth: 31, zoom: 1.03, frost: 5.2, saturation: 1.2, brightness: 1.015, shine: 0.92, shadow: 0.48 },
  { selector: '.dashboard-card', kind: 'panel', radius: 25, tintOpacity: 0.16, refraction: 1.16, depth: 23, zoom: 1.022, frost: 3.2, saturation: 1.14, brightness: 1, shine: 0.76, shadow: 0.34 },
  { selector: '#dashboard-account-trigger', kind: 'control', radius: 999, tintOpacity: 0.12, refraction: 1.1, depth: 18, zoom: 1.018, frost: 2.2, saturation: 1.12, brightness: 1, shine: 0.7, shadow: 0.28 },
  { selector: '#dashboard-account-details', kind: 'popover', radius: 24, tintOpacity: 0.24, refraction: 1.2, depth: 26, zoom: 1.024, frost: 4.2, saturation: 1.16, brightness: 1.01, shine: 0.84, shadow: 0.4 },
  { selector: '.account-modal', kind: 'account-center-shell', radius: 29, tintOpacity: 0.23, refraction: 1.26, depth: 28, zoom: 1.026, frost: 4.4, saturation: 1.18, brightness: 1.01, shine: 0.86, shadow: 0.44 },
  { selector: '.liquid-glass-settings', kind: 'panel', radius: 24, tintOpacity: 0.22, refraction: 1.16, depth: 22, zoom: 1.02, frost: 3.8, saturation: 1.15, brightness: 1, shine: 0.8, shadow: 0.38 },
  { selector: '.wallpaper-modal', kind: 'modal', radius: 25, tintOpacity: 0.22, refraction: 1.2, depth: 25, zoom: 1.023, frost: 4, saturation: 1.16, brightness: 1, shine: 0.82, shadow: 0.4 },
  { selector: '.hso-select-menu', kind: 'menu', radius: 20, tintOpacity: 0.22, refraction: 1.16, depth: 22, zoom: 1.02, frost: 3.8, saturation: 1.15, brightness: 1, shine: 0.8, shadow: 0.38 },
];

const SLOT_CLASS = 'hso-liquid-glass-slot';
const ROOT_CLASS = 'hso-liquid-glass-react-root';
const reducedTransparency = window.matchMedia?.('(prefers-reduced-transparency: reduce)') || { matches: false };
const slots = new Map();
const targetStyles = new Map();
let reactRoot = null;
let mount = null;
let started = false;
let raf = 0;
let observers = [];

const WEBGL_GLASS_DEFAULTS = Object.freeze({
  material: 'regular', transparency: 65, refraction: 14, frost: 1.15,
  dispersion: 0.018, specular: 46, lightAngle: -90, cornerRadius: 30, spring: 50,
  reduceMotion: false, reduceTransparency: false, increaseContrast: false,
});
const WEBGL_MATERIALS = Object.freeze({
  regular: { tint: 1, refraction: 1, frost: 1, specular: 1 },
  clear: { tint: 0.38, refraction: 1.18, frost: 0.55, specular: 1.12 },
  tinted: { tint: 1.5, refraction: 0.92, frost: 1.25, specular: 0.9 },
  'clear-bar': { tint: 0.64, refraction: 1.08, frost: 0.6, specular: 1.08 },
});
function readGlassSettings() {
  try {
    const source = JSON.parse(document.body?.dataset.hsoLiquidGlassSettings || '{}');
    const bounded = (key, min, max) => {
      const value = Number(source[key]);
      return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : WEBGL_GLASS_DEFAULTS[key];
    };
    return {
      material: Object.hasOwn(WEBGL_MATERIALS, source.material) ? source.material : 'regular',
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
  } catch {
    return { ...WEBGL_GLASS_DEFAULTS };
  }
}
function resolveWebGLSpec(spec, target, settings = readGlassSettings()) {
  const profile = WEBGL_MATERIALS[settings.material] || WEBGL_MATERIALS.regular;
  const height = target.getBoundingClientRect().height;
  return {
    ...spec,
    radius: spec.radius >= 90 ? Math.min(spec.radius, height / 2) : spec.radius * settings.cornerRadius / 30,
    tintOpacity: spec.tintOpacity * settings.transparency / 65 * profile.tint,
    refraction: spec.refraction * settings.refraction / 14 * profile.refraction,
    frost: spec.frost * settings.frost / 1.15 * profile.frost,
    dispersion: settings.dispersion,
    shine: Math.min(1.4, spec.shine * settings.specular / 46 * profile.specular),
    lightAngle: settings.lightAngle + 90,
    elasticity: settings.reduceMotion ? 0 : settings.spring / 50,
  };
}
function enabled() {
  return Boolean(document.body?.classList.contains('dashboard-page') &&
    document.body.dataset.hsoTheme === 'liquid-glass') &&
    !reducedTransparency.matches &&
    document.body.dataset.hsoLgReducedTransparency !== 'true';
}

function rememberStyle(target, property) {
  return {
    value: target.style.getPropertyValue(property),
    priority: target.style.getPropertyPriority(property),
  };
}

function restoreStyle(target, property, saved) {
  if (saved.value) target.style.setProperty(property, saved.value, saved.priority);
  else target.style.removeProperty(property);
}

function prepareTarget(target) {
  if (targetStyles.has(target)) return;

  const computed = getComputedStyle(target);
  const position = rememberStyle(target, 'position');
  const isolation = rememberStyle(target, 'isolation');
  const borderRadius = rememberStyle(target, 'border-radius');
  const changedPosition = computed.position === 'static';
  const changedIsolation = computed.isolation === 'auto';

  // Only static elements need a containing block for their absolute glass layer.
  // Preserve absolute/fixed positioning, especially on the account popover.
  if (changedPosition) target.style.setProperty('position', 'relative');
  if (changedIsolation) target.style.setProperty('isolation', 'isolate');

  targetStyles.set(target, { position, isolation, borderRadius, appliedBorderRadius: null, changedPosition, changedIsolation });
}

function restoreTarget(target) {
  const saved = targetStyles.get(target);
  if (!saved) return;
  if (saved.changedPosition) restoreStyle(target, 'position', saved.position);
  if (saved.changedIsolation) restoreStyle(target, 'isolation', saved.isolation);
  if (saved.appliedBorderRadius && target.style.getPropertyValue('border-radius') === saved.appliedBorderRadius) {
    restoreStyle(target, 'border-radius', saved.borderRadius);
  }
  targetStyles.delete(target);
}

function canHostSurface(target) {
  if (!target.isConnected || target.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
  const computed = getComputedStyle(target);
  return computed.display !== 'none' &&
    computed.visibility !== 'hidden' &&
    target.getClientRects().length > 0;
}

function getSlot(target) {
  let slot = slots.get(target);
  if (slot?.isConnected) return slot;

  prepareTarget(target);
  slot = document.createElement('div');
  slot.className = SLOT_CLASS;
  slot.dataset.glassStage = '';
  slot.setAttribute('aria-hidden', 'true');
  target.insertBefore(slot, target.firstChild);
  slots.set(target, slot);
  return slot;
}

function clearSlots() {
  for (const [target, slot] of slots) {
    slot.remove();
    restoreTarget(target);
  }
  slots.clear();
  for (const target of targetStyles.keys()) restoreTarget(target);
}

function collectTargets() {
  const found = [];
  const seen = new Set();
  const theme = document.body?.dataset.hsoTheme;
  const glassMode = document.body?.dataset.hsoGlassMode;
  const specs = theme === 'liquid-glass' && glassMode === 'webgl'
    ? LIQUID_GLASS_SURFACE_TARGETS
    : [];

  for (const spec of specs) {
    const matches = [...document.querySelectorAll(spec.selector)];
    matches.forEach((target, index) => {
      if (seen.has(target) || !canHostSurface(target)) return;
      seen.add(target);
      const resolved = resolveWebGLSpec(spec, target);
      const slot = getSlot(target);
      const saved = targetStyles.get(target);
      if (saved) {
        const radius = resolved.radius + 'px';
        if (target.style.getPropertyValue('border-radius') !== radius) {
          target.style.setProperty('border-radius', radius);
          saved.appliedBorderRadius = radius;
        }
      }
      found.push({
        ...resolved,
        target,
        slot,
        key: target.id || spec.selector + ':' + index,
      });
    });
  }

  // Hidden tabs, closed menus, and inert dashboard content leave the WebGL scene.
  for (const [target, slot] of slots) {
    if (seen.has(target)) continue;
    slot.remove();
    slots.delete(target);
    restoreTarget(target);
  }

  return found;
}

function accountNavigationLens(nav, surfaceHost = nav) {
  const tabs = [...nav.querySelectorAll(':scope > .account-tab')];
  if (!tabs.length) return null;

  // getBoundingClientRect() includes ancestor transforms. Convert the tab boxes
  // back into the surface host's untransformed CSS coordinate space before
  // mirroring them into GlassSurface's content layer.
  const bounds = surfaceHost.getBoundingClientRect();
  const layoutWidth = Math.max(surfaceHost.offsetWidth || bounds.width, 1);
  const layoutHeight = Math.max(surfaceHost.offsetHeight || bounds.height, 1);
  const scaleX = bounds.width / layoutWidth || 1;
  const scaleY = bounds.height / layoutHeight || 1;
  const originX = bounds.left + (surfaceHost.clientLeft || 0) * scaleX;
  const originY = bounds.top + (surfaceHost.clientTop || 0) * scaleY;
  const activeIndex = Math.max(0, tabs.findIndex(tab => tab.getAttribute('aria-selected') === 'true'));
  const items = tabs.map((tab, index) => {
    const box = tab.getBoundingClientRect();
    return {
      key: tab.dataset.accountTab || String(index),
      selected: tab.getAttribute('aria-selected') === 'true',
      html: tab.innerHTML,
      style: {
        left: `${((box.left - originX) / scaleX).toFixed(3)}px`,
        top: `${((box.top - originY) / scaleY).toFixed(3)}px`,
        width: `${(box.width / scaleX).toFixed(3)}px`,
        height: `${(box.height / scaleY).toFixed(3)}px`,
      },
    };
  });
  return { activeIndex, items };
}

function render() {
  if (!reactRoot || !document.body) return;
  if (!enabled()) {
    reactRoot.render(null);
    clearSlots();
    if (document.body.dataset.hsoTheme === 'liquid-glass' &&
        (reducedTransparency.matches || document.body.dataset.hsoLgReducedTransparency === 'true')) {
      document.body.dataset.hsoGlassStatus = 'reduced-transparency';
    } else {
      delete document.body.dataset.hsoGlassStatus;
    }
    delete document.body.dataset.hsoGlassRenderer;
    return;
  }

  // Still wallpapers use gentpan's SVG displacement filter. Live Heatwave and ReactBits
  // backdrops use this shared WebGL2 renderer so the canvas pixels are refracted too.
  if (document.body.dataset.hsoTheme === 'liquid-glass' && document.body.dataset.hsoGlassMode !== 'webgl') {
    reactRoot.render(null);
    clearSlots();
    delete document.body.dataset.hsoGlassRenderer;
    return;
  }
  if (document.body.dataset.hsoTheme === 'liquid-glass' && !supportsWebGL2()) {
    reactRoot.render(null);
    clearSlots();
    document.body.dataset.hsoGlassRenderer = 'css-fallback';
    document.body.dataset.hsoGlassStatus = 'fallback-blur';
    return;
  }

  const targets = collectTargets();
  if (!targets.length) {
    reactRoot.render(null);
    delete document.body.dataset.hsoGlassRenderer;
    document.body.dataset.hsoGlassStatus = 'idle';
    return;
  }

  // Each canvas is anchored inside its own element, behind that element's content.
  // GlassSurface's module-level engine shares one WebGL2 stage across these sheets.
  const portals = targets.map(({
    slot,
    target,
    kind,
    radius,
    tintOpacity,
    dispersion = 0,
    lightAngle = 0,
    elasticity = 1,
    refraction = 1.1,
    depth = 24,
    zoom = 1.022,
    frost = 8.2,
    saturation = 1.12,
    brightness = 0.96,
    shine = 0.82,
    shadow = 0.38,
    key,
  }) => {
    const navigationTarget = kind === 'account-center-shell'
      ? target.querySelector('.account-modal-nav')
      : kind === 'account-navigation-lens'
        ? target
        : null;
    const navigation = navigationTarget ? accountNavigationLens(navigationTarget, target) : null;
    return createPortal(
      <GlassSurface
        width="100%"
        height="100%"
        borderRadius={radius}
        refraction={refraction}
        depth={depth}
        zoom={zoom}
        dispersion={dispersion}
        frost={frost}
        tint="auto"
        tintOpacity={tintOpacity}
        saturation={saturation}
        brightness={brightness}
        shine={shine}
        lightAngle={lightAngle}
        shadow={shadow}
        elasticity={elasticity}
        interactive={false}
        followPointer={false}
        adaptive={false}
        intro={false}
        className="hso-liquid-glass-surface"
        style={{ position: 'absolute', inset: 0, zIndex: 0, pointerEvents: 'none' }}
      >
        {navigation && (
          <>
            <GlassLens control="tabs" value={navigation.activeIndex} />
            <div className="hso-liquid-glass-nav-mirror" aria-hidden="true">
              {navigation.items.map(item => (
                <button
                  key={item.key}
                  className="account-tab"
                  type="button"
                  aria-selected={String(item.selected)}
                  tabIndex={-1}
                  style={item.style}
                  dangerouslySetInnerHTML={{ __html: item.html }}
                />
              ))}
            </div>
          </>
        )}
      </GlassSurface>,
      slot,
      key
    );
  });

  reactRoot.render(<>{portals}</>);
  document.body.dataset.hsoGlassRenderer = 'glasssurface-webgl2-shared-stage';
  document.body.dataset.hsoGlassStatus = 'mounted';
}

function scheduleRender() {
  if (raf) return;
  raf = window.requestAnimationFrame(() => {
    raf = 0;
    render();
  });
}

function start() {
  if (started || !document.body?.classList.contains('dashboard-page')) return;
  started = true;
  mount = document.createElement('div');
  mount.className = ROOT_CLASS;
  mount.setAttribute('aria-hidden', 'true');
  document.body.append(mount);
  reactRoot = createRoot(mount);
  render();

  const watch = (target, options) => {
    if (!target) return;
    const observer = new MutationObserver(scheduleRender);
    observer.observe(target, options);
    observers.push(observer);
  };

  watch(document.body, { attributes: true, attributeFilter: ['data-hso-theme', 'data-hso-glass-mode', 'data-hso-wallpaper', 'data-hso-wallpaper-overlay', 'data-hso-background', 'data-hso-liquid-glass-settings'] });
  watch(document.body, { subtree: true, childList: true });
  watch(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden', 'inert', 'aria-hidden', 'aria-expanded'] });
  // The dropdown is hidden until the account pill opens; observe that state change so its glass surface mounts on demand.
  watch(document.getElementById('dashboard-account'), { attributes: true, attributeFilter: ['class', 'data-open'] });
  watch(document.getElementById('manage-account-overlay'), {
    attributes: true,
    attributeFilter: ['hidden', 'class', 'aria-hidden'],
  });
  watch(document.getElementById('hso-wallpaper-overlay'), { attributes: true, attributeFilter: ['hidden', 'class', 'aria-hidden'] });
  watch(document.querySelector('.dashboard-widgets'), {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['hidden', 'class', 'aria-hidden'],
  });
  watch(document.getElementById('dashboard-account-details'), {
    attributes: true,
    attributeFilter: ['class', 'aria-hidden'],
  });
  watch(document.querySelector('.account-modal-body'), {
    subtree: true,
    attributes: true,
    attributeFilter: ['hidden', 'aria-selected'],
  });
  window.addEventListener('resize', scheduleRender, { passive: true });
  const viewport = window.visualViewport;
  viewport?.addEventListener('resize', scheduleRender, { passive: true });
  viewport?.addEventListener('scroll', scheduleRender, { passive: true });
  const nav = document.querySelector('.account-modal-nav');
  const accountModal = document.querySelector('.account-modal');
  if (typeof ResizeObserver !== 'undefined') {
    const geometryObserver = new ResizeObserver(scheduleRender);
    [accountModal, accountModal?.querySelector('.account-modal-body'), nav]
      .filter(Boolean)
      .forEach(element => geometryObserver.observe(element));
    nav?.querySelectorAll('.account-tab').forEach(tab => geometryObserver.observe(tab));
    observers.push(geometryObserver);
  }
  const onNavScroll = () => scheduleRender();
  nav?.addEventListener('scroll', onNavScroll, { passive: true });
  const onModalTransitionEnd = event => {
    if ((event.target === accountModal || event.target === nav) && event.propertyName === 'transform') {
      scheduleRender();
    }
  };
  accountModal?.addEventListener('transitionend', onModalTransitionEnd);

  if (typeof reducedTransparency.addEventListener === 'function') {
    reducedTransparency.addEventListener('change', scheduleRender);
  } else {
    reducedTransparency.addListener?.(scheduleRender);
  }

  window.addEventListener('pagehide', () => {
    observers.forEach(observer => observer.disconnect());
    observers = [];
    reducedTransparency.removeEventListener?.('change', scheduleRender);
    reducedTransparency.removeListener?.(scheduleRender);
    window.removeEventListener('resize', scheduleRender);
    nav?.removeEventListener('scroll', onNavScroll);
    accountModal?.removeEventListener('transitionend', onModalTransitionEnd);
    viewport?.removeEventListener('resize', scheduleRender);
    viewport?.removeEventListener('scroll', scheduleRender);
    if (raf) window.cancelAnimationFrame(raf);
    reactRoot?.unmount();
    reactRoot = null;
    clearSlots();
    mount?.remove();
    mount = null;
  }, { once: true });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', start, { once: true });
} else {
  start();
}
