import React from 'react';
import '../liquid-glass/integration.jsx';
import { createRoot } from 'react-dom/client';
import { getStocktonAppearanceAt } from '../../../assets/web/heatwave-palette.js';
import './Antigravity.css';
import './AeroShards.css';
import './CRTWarp.css';
import './GradientWaves.css';
import './FaultyTerminal.css';
import './Iridescence.css';
import './backgrounds.css';

const ALLOWED_BACKGROUNDS = new Set(['heatwave', 'antigravity', 'aero-shards', 'crt-warp', 'gradient-waves', 'faulty-terminal', 'iridescence']);

// Keep optional VGPU/WebGPU startup isolated to Aero Shards instead of evaluating
// every renderer at page load. esbuild bundles the lazy imports into one browser asset.
const EFFECTS = Object.freeze({
  antigravity: React.lazy(() => import('./Antigravity.jsx')),
  'aero-shards': React.lazy(() => import('./AeroShards.jsx')),
  'crt-warp': React.lazy(() => import('./CRTWarp.jsx')),
  'gradient-waves': React.lazy(() => import('./GradientWaves.jsx')),
  'faulty-terminal': React.lazy(() => import('./FaultyTerminal.jsx')),
  iridescence: React.lazy(() => import('./Iridescence.jsx')),
});

const LAYOUT_FALLBACK_CSS = [
  '#hso-background-root{position:fixed!important;inset:0!important;z-index:0!important;width:100vw!important;height:100vh!important;height:100dvh!important;overflow:hidden!important;pointer-events:none!important;isolation:isolate!important}',
  '.hso-background-effect{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;overflow:hidden!important;pointer-events:none!important}',
  '.hso-background-effect>.antigravity,.hso-background-effect>.aero-shards,.hso-background-effect>.crt-warp-container,.hso-background-effect>.gradient-waves-container,.hso-background-effect>.faulty-terminal-container,.hso-background-effect>.iridescence-container{position:relative!important;width:100%!important;height:100%!important;min-height:100%!important;overflow:hidden!important}',
  '.hso-background-effect canvas{position:absolute!important;inset:0!important;display:block!important;width:100%!important;height:100%!important;pointer-events:none!important}',
].join('');

function installLayoutFallbacks(mount) {
  Object.assign(mount.style, { position: 'fixed', inset: '0', zIndex: '0', width: '100vw', height: '100vh', pointerEvents: 'none', isolation: 'isolate' });
  if (document.getElementById('hso-background-layout-fallbacks')) return;
  const style = document.createElement('style');
  style.id = 'hso-background-layout-fallbacks';
  style.textContent = LAYOUT_FALLBACK_CSS;
  document.head.append(style);
}

class BackgroundErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) {
    const message = String(error && error.message || error || 'Unknown renderer error').slice(0, 180);
    if (!this.props.preview && document.body) { document.body.dataset.hsoBackgroundStatus = 'error'; document.body.dataset.hsoBackgroundError = this.props.background; }
    console.error('[HSoCrack] Background ' + this.props.background + ' failed:', message);
  }
  componentDidMount() { this.markReady(); }
  componentDidUpdate() { this.markReady(); }
  markReady() {
    if (this.props.preview || this.state.failed || !document.body) return;
    document.body.dataset.hsoBackgroundStatus = 'ready';
    document.body.dataset.hsoBackgroundActive = this.props.background;
    delete document.body.dataset.hsoBackgroundError;
  }
  render() { return this.state.failed ? null : this.props.children; }
}

function BackgroundStage({ selected, palette, preview = false }) {
  if (!ALLOWED_BACKGROUNDS.has(selected) || selected === 'heatwave') return null;
  const Component = EFFECTS[selected];
  if (!Component) return null;
  const colors = Array.isArray(palette) && palette.length >= 5 ? palette : getStocktonAppearanceAt(new Date(), window.__hsoStocktonWeather || null).colors;
  let props = {};
  switch (selected) {
    case 'antigravity': props = { colors, colorMode: 'flow', interactive: false, clickRipple: false, clickBurst: false }; break;
    case 'aero-shards':
      props = { shardColor: colors[2], accentColor: colors[4], mouseInteraction: false, pulseOnClick: false, holdToGather: false, onError: (error) => {
        if (document.body) { document.body.dataset.hsoBackgroundStatus = 'error'; document.body.dataset.hsoBackgroundError = selected; }
        console.warn('[HSoCrack] Aero Shards could not initialize:', error && error.message || error);
      } };
      break;
    case 'crt-warp': props = { color: colors[3], backgroundColor: 'transparent', mouseReact: false, changeOnClick: false }; break;
    case 'gradient-waves': props = { horizonColor: colors[1], waveColor: colors[3], crestColor: colors[4], backgroundColor: 'transparent', mouseInteraction: false, swellOnClick: false }; break;
    case 'faulty-terminal': props = { tint: colors[3], mouseReact: false, clickEffect: 'none' }; break;
    case 'iridescence': props = { color: colors[3], mouseReact: false, clickSwirl: false }; break;
    default: return null;
  }
  return <div className="hso-background-effect" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'hidden', pointerEvents: 'none' }}>
    <BackgroundErrorBoundary key={selected} background={selected} preview={preview}>
      <React.Suspense fallback={null}><Component {...props} style={{ width: '100%', height: '100%' }} /></React.Suspense>
    </BackgroundErrorBoundary>
  </div>;
}

const previewMounts = new Map();

function clearBackgroundPreview(container) {
  const current = previewMounts.get(container);
  if (!current) return;
  current.destroy?.();
  current.root?.unmount();
  previewMounts.delete(container);
  container.replaceChildren();
}

function mountBackgroundPreview(container, selected) {
  if (!(container instanceof HTMLElement) || !ALLOWED_BACKGROUNDS.has(selected)) return () => {};
  clearBackgroundPreview(container);
  container.replaceChildren();
  container.style.position = 'relative';
  container.style.overflow = 'hidden';
  container.style.background = 'var(--hso-background-color, #0e1729)';

  if (selected === 'heatwave') {
    const canvas = document.createElement('canvas');
    canvas.className = 'hso-background-preview-canvas';
    Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block' });
    container.append(canvas);
    const destroy = window.HSoHeatwavePreview?.mount(canvas);
    previewMounts.set(container, { destroy });
  } else {
    const root = createRoot(container);
    const palette = getStocktonAppearanceAt(new Date(), window.__hsoStocktonWeather || null).colors;
    root.render(<BackgroundStage selected={selected} palette={palette} preview />);
    previewMounts.set(container, { root });
  }

  return () => clearBackgroundPreview(container);
}

window.HSoBackgroundPreviews = Object.freeze({ mount: mountBackgroundPreview, clear: clearBackgroundPreview });

const mount = document.getElementById('hso-background-root');
if (mount) {
  installLayoutFallbacks(mount);
  const root = createRoot(mount);
  const readSelection = () => { const value = document.body && document.body.dataset.hsoBackground || 'heatwave'; return ALLOWED_BACKGROUNDS.has(value) ? value : 'heatwave'; };
  let selected = readSelection();
  let currentWeather = window.__hsoStocktonWeather || null;
  let appearance = getStocktonAppearanceAt(new Date(), currentWeather);
  const renderBackground = () => {
    if (document.body) {
      document.body.dataset.hsoBackgroundManager = 'ready';
      document.body.dataset.hsoBackgroundSelection = selected;
      document.body.dataset.hsoBackgroundStatus = selected === 'heatwave' ? 'heatwave' : 'loading';
      if (selected === 'heatwave') document.body.dataset.hsoBackgroundActive = 'heatwave';
      delete document.body.dataset.hsoBackgroundError;
    }
    root.render(<BackgroundStage selected={selected} palette={appearance.colors} />);
  };
  renderBackground();
  const updateAppearance = () => {
    const next = getStocktonAppearanceAt(new Date(), currentWeather);
    if (next.key === appearance.key) return;
    appearance = next;
    renderBackground();
  };
  const paletteTimer = window.setInterval(updateAppearance, 15000);
  const onStocktonWeather = (event) => { currentWeather = event.detail && event.detail.weather || null; updateAppearance(); };
  const onBackgroundChange = (event) => {
    const next = ALLOWED_BACKGROUNDS.has(event.detail && event.detail.background) ? event.detail.background : readSelection();
    selected = next;
    renderBackground();
  };
  document.addEventListener('hso:background-change', onBackgroundChange);
  document.addEventListener('hso:stockton-weather', onStocktonWeather);
  window.addEventListener('pagehide', () => {
    window.clearInterval(paletteTimer);
    document.removeEventListener('hso:background-change', onBackgroundChange);
    document.removeEventListener('hso:stockton-weather', onStocktonWeather);
    root.unmount();
  }, { once: true });
}