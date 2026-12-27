import React from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import GlassSurface from './GlassSurface.jsx';
import './GlassSurface.css';

const TARGETS = [
  { selector: '#dashboard-topbar', radius: 26, tintOpacity: 0.2 },
  { selector: '.dashboard-card', radius: 25, tintOpacity: 0.18 },
  { selector: '#dashboard-account-trigger', radius: 999, tintOpacity: 0.2 },
  { selector: '#dashboard-account-details', radius: 26, tintOpacity: 0.32, refraction: 1.32, depth: 30, zoom: 1.045, frost: 6.8, saturation: 1.2, brightness: 1, shine: 0.96, shadow: 0.46 },
  { selector: '.account-modal', radius: 28, tintOpacity: 0.22 },
  { selector: '.account-tab[aria-selected="true"]', radius: 13, tintOpacity: 0.2 },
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
  return document.body?.dataset.hsoTheme === 'liquid-glass' && !reducedTransparency.matches;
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
  if (!target.isConnected || target.closest('[hidden], [inert]')) return false;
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

  for (const spec of TARGETS) {
    const matches = [...document.querySelectorAll(spec.selector)];
    matches.forEach((target, index) => {
      if (seen.has(target) || !canHostSurface(target)) return;
      seen.add(target);
      found.push({
        ...spec,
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

  const targets = collectTargets();
  if (!targets.length) {
    reactRoot.render(null);
    delete document.body.dataset.hsoGlassRenderer;
    document.body.dataset.hsoGlassStatus = 'idle';
    return;
  }

  // Each canvas is anchored inside its own element, behind that element's content.
  // GlassSurface's module-level engine shares one WebGL2 stage across these sheets.
  const portals = targets.map(({ slot, radius, tintOpacity, refraction = 1.1, depth = 24, zoom = 1.022, frost = 8.2, saturation = 1.12, brightness = 0.96, shine = 0.82, shadow = 0.38, key }) =>
    createPortal(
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
      />,
      slot,
      key
    )
  );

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

  watch(document.body, { attributes: true, attributeFilter: ['data-hso-theme'] });
  // The dropdown is hidden until the account pill opens; observe that state change so its glass surface mounts on demand.
  watch(document.getElementById('dashboard-account'), { attributes: true, attributeFilter: ['class', 'data-open'] });
  watch(document.getElementById('manage-account-overlay'), {
    attributes: true,
    attributeFilter: ['hidden', 'class'],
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
