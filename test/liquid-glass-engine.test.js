import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DEFAULTS, engine, createSpring } from '../assets/web/liquid-glass.js';

const root = new URL('../', import.meta.url);
const read = (name) => fs.readFileSync(new URL(name, root), 'utf8');

test('gentpan Liquid Glass engine is ported with its SVG and WebGL media renderers', () => {
  assert.equal(DEFAULTS.ior, 1.5);
  assert.equal(DEFAULTS.refraction, 18);
  assert.equal(DEFAULTS.chroma, 0.12);
  assert.equal(DEFAULTS.specular, 0.45);
  assert.ok(['blink', 'webkit', 'gecko', 'unknown'].includes(engine));
  const source = read('assets/web/liquid-glass.js');
  assert.match(source, /primitiveUnits: 'objectBoundingBox'/);
  assert.match(source, /color-interpolation-filters/);
  assert.match(source, /function bendScale/);
  assert.match(source, /engine === 'webkit'/);
  assert.match(source, /engine === 'gecko'/);
  assert.match(source, /MAP_CACHE_SIZE/);
  assert.match(read('assets/web/liquid-glass-components.js'), /customElements\.define/);
  assert.match(read('assets/web/liquid-glass-webgl-renderer.js'), /export function createGlassRenderer/);
});

test('ybouane TypeScript WebGL engine is ported and built locally', () => {
  const liquid = read('assets/web/liquid-glass-ybouane/src/LiquidGlass.ts');
  const renderer = read('assets/web/liquid-glass-ybouane/src/GlassRenderer.ts');
  const capture = read('assets/web/liquid-glass-ybouane/src/HtmlCapture.ts');
  const build = read('scripts/build-liquid-glass.mjs');
  assert.match(liquid, /export class LiquidGlass/);
  assert.match(liquid, /static async init/);
  assert.match(liquid, /markChanged\(/);
  assert.match(renderer, /export class GlassRenderer/);
  assert.match(renderer, /FS_GLASS|shader/);
  assert.match(capture, /from 'html-to-image'/);
  assert.equal((capture.match(/imagePlaceholder: IMAGE_PLACEHOLDER/g) || []).length, 2);
  const browserBundle = read('assets/web/liquid-glass-webgl.js');
  assert.equal((browserBundle.match(/imagePlaceholder:/g) || []).length, 2);
  assert.match(liquid, /hidden.*aria-hidden.*aria-selected/);
  assert.match(build, /liquid-glass-webgl\.js/);
  assert.match(build, /bundle: true/);
  assert.match(build, /format: 'esm'/);
});

test('the supplied GlassSurface WebGL2 engine powers dashboard Liquid Glass', () => {
  const glass = read('src/web/liquid-glass/GlassSurface.jsx');
  const glassCss = read('src/web/liquid-glass/GlassSurface.css');
  const integration = read('src/web/liquid-glass/integration.jsx');
  const manager = read('src/web/backgrounds/manager.jsx');
  const server = read('src/web/server.js');
  const account = read('assets/web/account.js');
  const responsive = read('src/web/theme-styles.js');

  assert.ok(glass.includes('const QUAD = `#version 300 es'));
  assert.ok(glass.includes('const GLASS = `#version 300 es'));
  assert.match(glass, /float sigma = max\(uSigma, 0\.3\)/);
  assert.match(glass, /const GEOMETRY_MOTION_PROPERTIES = new Set/);
  assert.match(glass, /requestAnimationFrame\(inspect\)/);
  assert.match(glass, /window\.visualViewport/);
  assert.ok(glass.includes('uniform sampler2D uPlate'));
  assert.ok(glass.includes('export const GlassGroup'));
  assert.ok(glass.includes('export const GlassLens'));
  assert.ok(glass.includes('export default GlassSurface'));
  assert.ok(glassCss.includes('.glass-surface__canvas'));
  assert.ok(glassCss.includes('.hso-liquid-glass-nav-mirror .account-tab'));
  assert.ok(!account.includes('accountTabIndicator'));
  assert.ok(integration.includes('createPortal'));
  assert.ok(integration.includes("import GlassSurface, { GlassLens } from './GlassSurface.jsx'"));
  assert.ok(!integration.includes('GlassGroup'));
  assert.ok(integration.includes('refraction={refraction}'));
  assert.ok(integration.includes('refraction: 1.32'));
  assert.ok(integration.includes('tintOpacity: 0.32'));
  assert.ok(integration.includes('dispersion={0}'));
  assert.ok(integration.includes('frost={frost}'));
  assert.ok(integration.includes('depth={depth}'));
  assert.ok(integration.includes('zoom={zoom}'));
  assert.ok(integration.includes('saturation={saturation}'));
  assert.ok(integration.includes('brightness={brightness}'));
  assert.ok(integration.includes('shadow={shadow}'));
  assert.ok(integration.includes('shine={shine}'));
  assert.ok(integration.includes('tintOpacity: 0.18'));
  assert.ok(integration.includes("target.closest('[hidden], [inert]')"));
  assert.ok(integration.includes("computed.position === 'static'"));
  assert.ok(integration.includes("target.style.setProperty('position', 'relative')"));
  assert.match(integration, /selector: '#dashboard-account-details', radius: 26/);
  assert.ok(integration.includes("selector: '.account-modal-nav'"));
  assert.ok(integration.includes("kind: 'account-center-shell'"));
  assert.ok(integration.includes("? TARGETS"));
  assert.doesNotMatch(integration, /\? \[\.\.\.TARGETS, ACCOUNT_NAV_TARGET\]/);
  assert.ok(integration.includes("accountNavigationLens(navigationTarget, target)"));
  assert.ok(integration.includes("surfaceHost.offsetWidth"));
  assert.ok(integration.includes("surfaceHost.offsetHeight"));
  assert.ok(integration.includes("surfaceHost.clientLeft"));
  assert.ok(integration.includes("surfaceHost.clientTop"));
  assert.ok(integration.includes("accountModal?.addEventListener('transitionend'"));
  assert.ok(integration.includes("nav?.addEventListener('scroll'"));
  assert.ok(integration.includes('<GlassLens control="tabs" value={navigation.activeIndex} />'));
  assert.ok(integration.includes("kind: 'account-navigation-lens'"));
  assert.ok(integration.includes('refraction: 1.32'));
  assert.doesNotMatch(integration, /selector: '\.account-tab\[aria-selected/);
  assert.ok(integration.includes("watch(document.getElementById('dashboard-account-details')"));
  assert.ok(integration.includes("new ResizeObserver(scheduleRender)"));
  assert.ok(integration.includes("watch(document.getElementById('dashboard-account')"));
  assert.ok(integration.includes("watch(document.querySelector('.dashboard-widgets')"));
  assert.ok(integration.includes('window.visualViewport'));
  assert.ok(integration.includes("attributeFilter: ['class', 'data-open']"));
  for (const innerPanel of ['#account-panel-details .account-detail-card', '#account-panel-connections .jupiter-connection', '#account-panel-customization .customization-group']) {
    assert.equal(integration.includes(innerPanel), false, innerPanel + ' must not receive a separate glass surface');
  }
  assert.ok(glassCss.includes('.account-modal-sidebar,') && glassCss.includes('.account-modal-nav {'));
  assert.ok(glassCss.includes('border-radius: 0 !important'));
  assert.ok(glassCss.includes('.account-detail-card,') && glassCss.includes('.jupiter-connection,') && glassCss.includes('.customization-group {'));
  assert.ok(glassCss.includes('border: 0 !important'));
  assert.ok(integration.includes('zIndex: -1'));
  assert.ok(integration.includes('prefers-reduced-transparency'));
  for (const target of [
    '#dashboard-topbar',
    '.dashboard-card',
    '#dashboard-account-trigger',
    '#dashboard-account-details',
    '.account-modal',
  ]) assert.ok(integration.includes(target), target + ' glass target');
  assert.ok(manager.includes("import '../liquid-glass/integration.jsx';"));
  assert.ok(account.includes("theme: 'liquid-glass'"));
  assert.ok(!server.includes('liquid-glass-ui.js?v='));
  assert.ok(server.includes('backgrounds.bundle.js?v=liquid-glass-single-shell-nav-lens-20261227'));
  assert.ok(server.includes('backgrounds.bundle.css?v=liquid-glass-unified-account-shell-20261227'));
  assert.ok(glassCss.includes('background: transparent !important'));
  assert.ok(glassCss.includes('border-color: transparent !important'));
  assert.ok(glassCss.includes('.account-tab:hover:not([aria-selected="true"])'));
  assert.ok(glassCss.includes('#dashboard-account-trigger::before'));
  const glassRendererReset = glassCss.slice(
    glassCss.indexOf('@media (prefers-reduced-transparency: no-preference)'),
    glassCss.indexOf('/* The sidebar is part')
  );
  assert.doesNotMatch(glassRendererReset, /#dashboard-account-details/);
  assert.ok(glassCss.includes('body.dashboard-page[data-hso-theme="liquid-glass"] #dashboard-account-details,'));
  assert.ok(glassCss.includes('z-index: -1 !important'));
  assert.ok(glass.includes('Math.min(window.devicePixelRatio || 1, 2)'));
  assert.ok(glassCss.includes('prefers-reduced-transparency: no-preference'));
  assert.ok(glassCss.includes('data-hso-glass-renderer="glasssurface-webgl2-shared-stage"'));
  for (const breakpoint of ['900px', '680px', '480px', '360px']) {
    assert.ok(responsive.includes('@media(max-width:' + breakpoint + ')'), breakpoint + ' responsive breakpoint');
  }
  assert.ok(responsive.includes('100svh'));
  assert.ok(responsive.includes('env(safe-area-inset-left)'));
});

test('gentpan spring utility can be created and stopped in a non-browser runtime', () => {
  const spring = createSpring(0, () => {});
  spring.stop();
  assert.equal(spring.value, 0);
});
