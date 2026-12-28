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

test('the documented Liquid Glass system owns the full dashboard theme', () => {
  const glass = read('src/web/liquid-glass/GlassSurface.jsx');
  const glassCss = read('src/web/liquid-glass/GlassSurface.css');
  const integration = read('src/web/liquid-glass/integration.jsx');
  const manager = read('src/web/backgrounds/manager.jsx');
  const server = read('src/web/server.js');
  const account = read('assets/web/account.js');
  const responsive = read('src/web/theme-styles.js');
  const system = read('assets/web/liquid-glass-system.js');
  const css = read('assets/web/liquid-glass-system.css');
  const componentLibrary = read('assets/web/liquid-glass-components.js');
  const designDoc = read('docs/LIQUID_GLASS_DESIGN.md');
  const browserBundle = read('assets/web/backgrounds.bundle.js');

  assert.ok(glass.includes('const QUAD = `#version 300 es'));
  assert.ok(glass.includes('const GLASS = `#version 300 es'));
  assert.ok(glass.includes('float sigma = max(uSigma, 0.3)'));
  assert.match(glass, /const GEOMETRY_MOTION_PROPERTIES = new Set/);
  assert.ok(glass.includes('requestAnimationFrame(inspect)'));
  assert.ok(glass.includes('window.visualViewport'));
  assert.ok(glassCss.includes('.glass-surface__canvas'));
  assert.ok(manager.includes("import '../liquid-glass/integration.jsx';"));
  assert.ok(account.includes("theme: 'liquid-glass'"));
  assert.ok(account.includes("heatwaveCanvas?.toggleAttribute('data-dynamic'"));
  assert.ok(account.includes("backgroundRoot?.toggleAttribute('data-dynamic'"));
  assert.ok(server.includes('canvas id="heatwave-canvas" data-dynamic'));

  // Still wallpaper uses gentpan SVG displacement; live canvases use the Ybouane WebGL2 path.
  assert.ok(integration.includes('LIQUID_GLASS_SURFACE_TARGETS'));
  assert.ok(integration.includes("glassMode === 'webgl'"));
  assert.ok(integration.includes('supportsWebGL2'));
  assert.ok(integration.includes('fallback-blur'));
  assert.ok(integration.includes('ACCOUNT_NAV_TARGET'));
  assert.ok(integration.includes('account-center-shell'));
  assert.ok(system.includes("return stillWallpaper ? 'svg' : 'webgl';"));
  assert.ok(system.includes("if (mode !== 'svg')"));
  assert.ok(system.includes("const BODY_SELECTOR = 'body.dashboard-page';"));
  assert.ok(system.includes("'data-hso-wallpaper-overlay'"));
  assert.ok(system.includes("import { Surface, createSpring, engine, reducedMotion } from './liquid-glass-components.js'"));
  assert.ok(system.includes('new Surface('));
  assert.ok(system.includes('data-hso-lg-kind'));
  assert.ok(system.includes('aria-selected'));
  assert.ok(system.includes('createSpring('));
  assert.ok(system.includes('setDelta('));
  assert.ok(system.includes('state.surface.root.remove()'));
  assert.ok(system.includes('prefers-reduced-transparency'));
  assert.ok(system.includes('visualViewport'));
  assert.ok(system.includes('pagehide'));
  assert.ok(system.includes('data-hso-wallpaper'));
  assert.ok(system.includes('.hso-select-menu'));
  assert.ok(system.includes('MutationObserver'));
  assert.ok(system.includes('ResizeObserver'));
  assert.ok(css.includes('--lg-accent:'));
  assert.ok(css.includes('--lg-tint:'));
  assert.ok(css.includes('.lg-surface__glass--fallback'));
  assert.ok(css.includes('.hso-select-menu'));
  assert.ok(css.includes('prefers-reduced-transparency: reduce'));
  assert.ok(css.includes('body.dashboard-page[data-hso-theme="liquid-glass"]'));
  assert.ok(css.includes('.account-tab[aria-selected="true"]'));
  assert.ok(css.includes('transform: translate3d(0, 0, 0)'));
  assert.ok(css.includes('hso-lg-menu-enter'));
  assert.ok(css.includes('dashboard-account-details.hso-account-popover.is-open'));
  assert.ok(css.includes('data-hso-glass-renderer="glasssurface-webgl2-shared-stage"'));
  assert.ok(css.includes('data-hso-glass-renderer="css-fallback"'));
  assert.ok(css.includes('position: relative !important'));
  assert.ok(!css.includes('position:sticky'));
  assert.ok(!css.includes('position: sticky'));
  assert.ok(!css.includes('scale('));
  assert.ok(!css.includes('perspective('));
  assert.ok(!css.includes('backdrop-filter: blur(34px)'));
  assert.ok(componentLibrary.includes('Surface };'));
  assert.ok(server.includes('liquid-glass-system.css?v=liquid-glass-dual-renderer-20261227-r3'));
  assert.ok(server.includes('liquid-glass-system.js?v=liquid-glass-dual-renderer-20261227-r3'));
  assert.ok(server.includes('backgrounds.bundle.js?v=liquid-glass-dual-renderer-20261227-r3'));
  assert.ok(browserBundle.includes('data-hso-glass-mode'));
  assert.ok(browserBundle.includes('glasssurface-webgl2-shared-stage'));
  assert.ok(browserBundle.includes('css-fallback'));
  assert.ok(!server.includes('liquid-glass-ui.js?v='));
  assert.ok(designDoc.includes('two upstream engines'));
  assert.ok(designDoc.includes('Still wallpaper'));
  assert.ok(designDoc.includes('live canvas scenes'));
  assert.ok(designDoc.includes('reduced-transparency'));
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
