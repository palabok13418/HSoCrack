import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DEFAULTS, engine, createSpring } from '../assets/web/liquid-glass.js';

const root = new URL('../', import.meta.url);
const read = (name) => fs.readFileSync(new URL(name, root), 'utf8');

test('vendored optical engine retains the upstream refraction model', () => {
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
  assert.match(source, /decode\(\)/);
  assert.match(source, /MAP_CACHE_SIZE/);
});

test('dashboard integration uses backdrop optics only on floating functional surfaces', () => {
  const integration = read('assets/web/liquid-glass-ui.js');
  const styles = read('src/web/theme-styles.js');
  const server = read('src/web/server.js');
  assert.match(integration, /mode: 'backdrop'/);
  assert.match(integration, /createSpring/);
  assert.match(integration, /prefers-reduced-transparency/);
  assert.match(integration, /dashboard-topbar/);
  assert.match(integration, /dashboard-account-details/);
  assert.match(integration, /manage-account-modal/);
  assert.ok(integration.includes("selector: '.account-modal'"));
  assert.match(integration, /frosted-fallback/);
  assert.match(styles, /body\.dashboard-page\[data-hso-theme="liquid-glass"\] \.dashboard-topbar/);
  assert.match(styles, /prefers-reduced-transparency:reduce/);
  assert.match(styles, /prefers-contrast:more/);
  assert.match(server, /liquid-glass-ui\.js\?v=liquid-glass-optics-20261225/);
  assert.match(server, /liquid-glass\\.js/);
});

test('spring utility can be created and stopped in a non-browser runtime', () => {
  const spring = createSpring(0, () => {});
  spring.stop();
  assert.equal(spring.value, 0);
});
