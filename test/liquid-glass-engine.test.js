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

  assert.ok(glass.includes('const QUAD = \`#version 300 es'));
  assert.ok(glass.includes('const GLASS = \`#version 300 es'));
  assert.match(glass, /uniform sampler2D uPlate/);
  assert.match(glass, /export const GlassGroup/);
  assert.match(glass, /export const GlassLens/);
  assert.match(glass, /export default GlassSurface/);
  assert.match(glassCss, /\\.glass-surface__canvas/);
  assert.match(integration, /createPortal/);
  assert.match(integration, /import GlassSurface, \\{ GlassGroup \\}/);
  assert.match(integration, /refraction=\\{1\\.18\\}/);
  assert.match(integration, /prefers-reduced-transparency/);
  for (const target of [
    '#dashboard-topbar',
    '.dashboard-card',
    '#dashboard-account-trigger',
    '#dashboard-account-details',
    '.account-modal',
    '.account-modal-nav',
    '.account-detail-card',
    '.jupiter-connection',
    '.customization-group',
  ]) assert.ok(integration.includes(target), target + ' glass target');
  assert.match(manager, /import '\\.\\.\\/liquid-glass\\/integration\\.jsx'/);
  assert.match(account, /theme: 'liquid-glass'/);
  assert.doesNotMatch(server, /liquid-glass-ui\\.js\\?v=/);
  assert.match(server, /backgrounds\\.bundle\\.js\\?v=backgrounds-user-glasssurface-20261226/);
  assert.match(glassCss, /background: transparent !important/);
  assert.match(glassCss, /prefers-reduced-transparency: no-preference/);
});
test('gentpan spring utility can be created and stopped in a non-browser runtime', () => {
  const spring = createSpring(0, () => {});
  spring.stop();
  assert.equal(spring.value, 0);
});
