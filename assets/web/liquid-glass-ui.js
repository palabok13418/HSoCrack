import { createGlass, createSpring, engine } from './liquid-glass.js';

const body = document.body;
const reducedTransparency = window.matchMedia?.('(prefers-reduced-transparency: reduce)') || { matches: false };
const surfaces = [];
let themeObserver = null;
let menuObserver = null;
let overlayObserver = null;
let started = false;

const GLASS_SURFACES = [
  {
    id: 'dashboard-topbar',
    refraction: 14,
    bezel: 1,
    curvature: 2.5,
    radius: 26,
    chroma: 0.12,
    specular: 0.82,
    specularWidth: 2.5,
    lightAngle: -120,
    blur: 1.2,
    mapScale: 0.9,
    fallback: 'blur(20px) saturate(1.7)',
    animate: false,
  },
  {
    id: 'dashboard-account-details',
    refraction: 22,
    bezel: 0.62,
    curvature: 4,
    radius: 24,
    chroma: 0.14,
    specular: 0.66,
    specularWidth: 2.2,
    lightAngle: -125,
    blur: 1.6,
    mapScale: 1,
    fallback: 'blur(24px) saturate(1.75)',
    animate: true,
  },
  {
    id: 'manage-account-modal',
    selector: '.account-modal',
    refraction: 15,
    bezel: 0.46,
    curvature: 4,
    radius: 28,
    chroma: 0.085,
    specular: 0.58,
    specularWidth: 2.4,
    lightAngle: -120,
    blur: 2,
    mapScale: 0.82,
    fallback: 'blur(28px) saturate(1.65)',
    animate: true,
  },
];

function pointerLighting(element) {
  let frame = 0;
  let pending = null;
  const move = (event) => {
    if (event.pointerType === 'touch' || body.dataset.hsoTheme !== 'liquid-glass') return;
    const rect = element.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    pending = {
      x: Math.max(0, Math.min(100, ((event.clientX - rect.left) / rect.width) * 100)),
      y: Math.max(0, Math.min(100, ((event.clientY - rect.top) / rect.height) * 100)),
    };
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!pending) return;
      element.style.setProperty('--hso-glass-pointer-x', pending.x.toFixed(1) + '%');
      element.style.setProperty('--hso-glass-pointer-y', pending.y.toFixed(1) + '%');
      pending = null;
    });
  };
  const leave = () => {
    pending = null;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    element.style.setProperty('--hso-glass-pointer-x', '50%');
    element.style.setProperty('--hso-glass-pointer-y', '38%');
  };
  element.addEventListener('pointermove', move, { passive: true });
  element.addEventListener('pointerleave', leave, { passive: true });
  return () => {
    element.removeEventListener('pointermove', move);
    element.removeEventListener('pointerleave', leave);
    leave();
  };
}

function mountSurface(config, element) {
  const glass = createGlass(element, {
    mode: 'backdrop',
    fit: true,
    refraction: config.refraction,
    bezel: config.bezel,
    curvature: config.curvature,
    radius: config.radius,
    ior: 1.5,
    chroma: config.chroma,
    specular: config.specular,
    specularWidth: config.specularWidth,
    lightAngle: config.lightAngle,
    blur: config.blur,
    mapScale: config.mapScale,
    fallback: config.fallback,
  });

  let spring = null;
  if (config.animate) {
    // The optical map is static while the lens strength moves: this only changes the
    // displacement scale, not the per-pixel map or its cached PNG.
    glass.update({ refraction: 0 });
    spring = createSpring(0, (progress) => {
      glass.update({ refraction: config.refraction * progress });
    }, { stiffness: 470, damping: 36, mass: 1 });
  }

  const removePointerLighting = pointerLighting(element);
  return {
    key: config.id,
    element,
    glass,
    setOpen(open) {
      spring?.set(open ? 1 : 0);
    },
    destroy() {
      spring?.stop();
      removePointerLighting();
      glass.destroy();
    },
  };
}

function currentOpenState() {
  return {
    menu: Boolean(document.getElementById('dashboard-account')?.classList.contains('is-open')),
    modal: Boolean(document.getElementById('manage-account-overlay')?.classList.contains('is-open')),
  };
}

function teardown() {
  for (const surface of surfaces.splice(0)) surface.destroy();
  delete body.dataset.hsoGlassRenderer;
  delete body.dataset.hsoGlassStatus;
}

function syncGlass() {
  const shouldRun = body.dataset.hsoTheme === 'liquid-glass' && !reducedTransparency.matches;
  if (!shouldRun) {
    teardown();
    if (body.dataset.hsoTheme === 'liquid-glass' && reducedTransparency.matches) {
      body.dataset.hsoGlassStatus = 'reduced-transparency';
    }
    return;
  }

  if (surfaces.length) return;
  const open = currentOpenState();
  try {
    for (const config of GLASS_SURFACES) {
      const element = config.selector ? document.querySelector(config.selector) : document.getElementById(config.id);
      if (!element) continue;
      const surface = mountSurface(config, element);
      surfaces.push(surface);
      if (config.id === 'dashboard-account-details') surface.setOpen(open.menu);
      if (config.id === 'manage-account-modal') surface.setOpen(open.modal);
    }
    body.dataset.hsoGlassRenderer = engine;
    body.dataset.hsoGlassStatus = engine === 'blink' ? 'refractive' : 'frosted-fallback';
  } catch (error) {
    teardown();
    body.dataset.hsoGlassStatus = 'fallback';
    console.warn('[HSoCrack] Liquid Glass enhancement unavailable; CSS materials remain active.', error);
  }
}

function updateOpenSurface(id, open) {
  surfaces.find((surface) => surface.key === id)?.setOpen(open);
}

function start() {
  if (started) return;
  started = true;
  syncGlass();

  const account = document.getElementById('dashboard-account');
  const overlay = document.getElementById('manage-account-overlay');
  if (account) {
    menuObserver = new MutationObserver(() => updateOpenSurface(
      'dashboard-account-details',
      account.classList.contains('is-open'),
    ));
    menuObserver.observe(account, { attributes: true, attributeFilter: ['class'] });
  }
  if (overlay) {
    overlayObserver = new MutationObserver(() => updateOpenSurface(
      'manage-account-modal',
      overlay.classList.contains('is-open'),
    ));
    overlayObserver.observe(overlay, { attributes: true, attributeFilter: ['class'] });
  }

  themeObserver = new MutationObserver((records) => {
    if (records.some((record) => record.attributeName === 'data-hso-theme')) syncGlass();
  });
  themeObserver.observe(body, { attributes: true, attributeFilter: ['data-hso-theme'] });

  if (typeof reducedTransparency.addEventListener === 'function') {
    reducedTransparency.addEventListener('change', syncGlass);
  } else {
    reducedTransparency.addListener?.(syncGlass);
  }
  window.addEventListener('pagehide', () => {
    themeObserver?.disconnect();
    menuObserver?.disconnect();
    overlayObserver?.disconnect();
    reducedTransparency.removeEventListener?.('change', syncGlass);
    reducedTransparency.removeListener?.(syncGlass);
    teardown();
  }, { once: true });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', start, { once: true });
} else {
  start();
}
