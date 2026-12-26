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

test('Liquid Glass default theme runs both actual upstream engines on functional surfaces', () => {
  const integration = read('assets/web/liquid-glass-ui.js');
  const account = read('assets/web/account.js');
  const server = read('src/web/server.js');
  const styles = read('src/web/theme-styles.js');
  assert.match(account, /theme: 'liquid-glass'/);
  assert.match(server, /data-hso-theme="liquid-glass"/);
  assert.match(integration, /LiquidGlass\.init/);
  assert.match(integration, /createGlass\(/);
  assert.match(integration, /mode: 'backdrop'/);
  assert.match(integration, /dashboard-topbar/);
  assert.match(integration, /dashboard-account-details/);
  assert.match(integration, /account-modal/);
  assert.match(integration, /createGlassRenderer/);
  assert.match(integration, /liquid-glass-components/);
  assert.match(integration, /prefers-reduced-transparency/);
  assert.match(styles, /data-hso-theme="liquid-glass"[^]*?isolation:isolate/);
  assert.match(styles, /prefers-reduced-transparency:reduce/);
  assert.match(styles, /prefers-contrast:more/);
  for (const asset of ['liquid-glass.js','liquid-glass-components.js','liquid-glass-webgl-renderer.js','liquid-glass-webgl.js']) {
    assert.ok(server.includes(asset), asset + ' route');
  }
});

test('gentpan spring utility can be created and stopped in a non-browser runtime', () => {
  const spring = createSpring(0, () => {});
  spring.stop();
  assert.equal(spring.value, 0);
});
