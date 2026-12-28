import React from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import GlassSurface, { GlassLens } from './GlassSurface.jsx';
import './GlassSurface.css';

const ACCOUNT_NAV_TARGET = {
  selector: '.account-modal-nav',
  kind: 'account-navigation-lens',
  radius: 13,
  tintOpacity: 0.2,
  refraction: 1.32,
  depth: 30,
  zoom: 1.045,
  frost: 6.8,
  saturation: 1.2,
  brightness: 1,
  shine: 0.96,
  shadow: 0.46,
};

// Animated backdrops are captured from live canvas/DOM pixels by the WebGL2 scene renderer.
const LIQUID_GLASS_SURFACE_TARGETS = [
  { selector: '#dashboard-topbar', kind: 'chrome', radius: 28, tintOpacity: 0.2, refraction: 1.24, depth: 26, zoom: 1.025, frost: 2.5, saturation: 1.18, brightness: 1.02, shine: 0.82, shadow: 0.4 },
  { selector: '.dashboard-card', kind: 'panel', radius: 25, tintOpacity: 0.16, refraction: 1.16, depth: 23, zoom: 1.022, frost: 3.2, saturation: 1.14, brightness: 1, shine: 0.76, shadow: 0.34 },
  { selector: '#dashboard-account-trigger', kind: 'control', radius: 999, tintOpacity: 0.12, refraction: 1.1, depth: 18, zoom: 1.018, frost: 2.2, saturation: 1.12, brightness: 1, shine: 0.7, shadow: 0.28 },
  { selector: '#dashboard-account-details', kind: 'popover', radius: 24, tintOpacity: 0.24, refraction: 1.2, depth: 26, zoom: 1.024, frost: 4.2, saturation: 1.16, brightness: 1.01, shine: 0.84, shadow: 0.4 },
  { selector: '.account-modal', kind: 'account-center-shell', radius: 29, tintOpacity: 0.23, refraction: 1.26, depth: 28, zoom: 1.026, frost: 4.4, saturation: 1.18, brightness: 1.01, shine: 0.86, shadow: 0.44 },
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

function enabled() {
  return Boolean(document.body?.classList.contains('dashboard-page') && document.body.dataset.hsoTheme) &&
    !reducedTransparency.matches;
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
  const changedPosition = computed.position === 'static';
  const changedIsolation = computed.isolation === 'auto';

  // Only static elements need a containing block for their absolute glass layer.
  // Preserve absolute/fixed positioning, especially on the account popover.
  if (changedPosition) target.style.setProperty('position', 'relative');
  if (changedIsolation) target.style.setProperty('isolation', 'isolate');

  targetStyles.set(target, { position, isolation, changedPosition, changedIsolation });
}

function restoreTarget(target) {
  const saved = targetStyles.get(target);
  if (!saved) return;
  if (saved.changedPosition) restoreStyle(target, 'position', saved.position);
  if (saved.changedIsolation) restoreStyle(target, 'isolation', saved.isolation);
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
    : theme && theme !== 'liquid-glass' ? [ACCOUNT_NAV_TARGET] : [];

  for (const spec of specs) {
    const matches = [...document.querySelectorAll(spec.selector)];
    matches.forEach((target, index) => {
      if (seen.has(target) || !canHostSurface(target)) return;
      seen.add(target);
      found.push({
        ...spec,
        target,
        slot: getSlot(target),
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
    if (document.body.dataset.hsoTheme === 'liquid-glass' && reducedTransparency.matches) {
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
        dispersion={0}
        frost={frost}
        tint="auto"
        tintOpacity={tintOpacity}
        saturation={saturation}
        brightness={brightness}
        shine={shine}
        lightAngle={0}
        shadow={shadow}
        interactive={false}
        followPointer={false}
        adaptive={false}
        intro={false}
        className="hso-liquid-glass-surface"
        style={{ position: 'absolute', inset: 0, zIndex: -1, pointerEvents: 'none' }}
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

  watch(document.body, { attributes: true, attributeFilter: ['data-hso-theme', 'data-hso-glass-mode', 'data-hso-wallpaper', 'data-hso-wallpaper-overlay', 'data-hso-background'] });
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
