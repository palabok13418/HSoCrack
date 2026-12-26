import React from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import GlassSurface, { GlassGroup } from './GlassSurface.jsx';
import './GlassSurface.css';

const TARGETS = [
  { selector: '#dashboard-topbar', radius: 26, tintOpacity: 0.18 },
  { selector: '.dashboard-card', radius: 25, tintOpacity: 0.18 },
  { selector: '#dashboard-account-trigger', radius: 999, tintOpacity: 0.2 },
  { selector: '#dashboard-account-details', radius: 22, tintOpacity: 0.24 },
  { selector: '.account-modal', radius: 28, tintOpacity: 0.2 },
  { selector: '.account-modal-nav', radius: 22, tintOpacity: 0.17 },
  { selector: '.account-tab[aria-selected="true"]', radius: 13, tintOpacity: 0.16 },
  { selector: '#account-panel-details .account-detail-card', radius: 20, tintOpacity: 0.2 },
  { selector: '#account-panel-connections .jupiter-connection', radius: 22, tintOpacity: 0.2 },
  { selector: '#account-panel-customization .customization-group', radius: 22, tintOpacity: 0.18 },
];

const SLOT_CLASS = 'hso-liquid-glass-slot';
const ROOT_CLASS = 'hso-liquid-glass-react-root';
const reducedTransparency = window.matchMedia?.('(prefers-reduced-transparency: reduce)') || { matches: false };
const slots = new Map();
let reactRoot = null;
let mount = null;
let started = false;
let raf = 0;
let observers = [];

function enabled() {
  return document.body?.dataset.hsoTheme === 'liquid-glass' && !reducedTransparency.matches;
}

function getSlot(target) {
  let slot = slots.get(target);
  if (slot?.isConnected) return slot;
  slot = document.createElement('div');
  slot.className = SLOT_CLASS;
  slot.dataset.glassStage = '';
  slot.setAttribute('aria-hidden', 'true');
  target.insertBefore(slot, target.firstChild);
  slots.set(target, slot);
  return slot;
}

function clearSlots() {
  for (const slot of slots.values()) slot.remove();
  slots.clear();
}

function collectTargets() {
  const found = [];
  const seen = new Set();
  for (const spec of TARGETS) {
    const matches = [...document.querySelectorAll(spec.selector)];
    matches.forEach((target, index) => {
      if (seen.has(target) || !target.isConnected) return;
      seen.add(target);
      found.push({
        ...spec,
        slot: getSlot(target),
        key: target.id || spec.selector + ':' + index,
      });
    });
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

  const portals = collectTargets().map(({ slot, radius, tintOpacity, key }) =>
    createPortal(
      <GlassSurface
        width="100%"
        height="100%"
        borderRadius={radius}
        tint="auto"
        tintOpacity={tintOpacity}
        interactive={false}
        followPointer={false}
        adaptive={false}
        intro={false}
        className="hso-liquid-glass-surface"
        style={{ position: 'absolute', inset: 0, zIndex: 0, pointerEvents: 'none' }}
      />,
      slot,
      key
    )
  );

  reactRoot.render(
    <GlassGroup
      className="hso-liquid-glass-group"
      merge={0}
      refraction={1.18}
      depth={25}
      zoom={1.045}
      dispersion={0.16}
      frost={3.2}
      saturation={1.16}
      brightness={1.035}
      shine={1.22}
      lightAngle={0}
      shadow={0.46}
      followPointer={false}
      showFps={false}
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
        zIndex: 2147483000,
        pointerEvents: 'none',
        overflow: 'visible',
      }}
    >
      {portals}
    </GlassGroup>
  );
  document.body.dataset.hsoGlassRenderer = 'glasssurface-webgl2';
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
  watch(document.getElementById('manage-account-overlay'), {
    attributes: true,
    attributeFilter: ['hidden', 'class'],
  });
  watch(document.getElementById('dashboard-account'), {
    attributes: true,
    attributeFilter: ['class', 'data-open'],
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
