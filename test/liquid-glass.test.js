import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const themeStyles = fs.readFileSync(path.join(root, 'src', 'web', 'theme-styles.js'), 'utf8');
const accountScript = fs.readFileSync(path.join(root, 'assets', 'web', 'account.js'), 'utf8');
const liquidStart = themeStyles.lastIndexOf('/* HSoCrack Liquid Glass: floating functional surfaces');

test('Liquid Glass keeps glass on the functional layer and content cards solid', () => {
  assert.notEqual(liquidStart, -1, 'dedicated Liquid Glass design system is present');
  const liquid = themeStyles.slice(liquidStart);
  for (const token of [
    '--hso-lg-regular-fill:rgba(11,21,36,.74)',
    '--hso-lg-content-surface:#111e32',
    'position:sticky',
    'backdrop-filter:blur(28px)',
    '.dashboard-account-details',
    '.account-modal',
    'background:var(--hso-lg-content-surface)',
    'backdrop-filter:none',
  ]) assert.ok(liquid.includes(token), token);
  assert.ok(liquid.includes('prefers-color-scheme:light'));
  assert.ok(liquid.includes('prefers-reduced-transparency:reduce'));
  assert.ok(liquid.includes('prefers-reduced-motion:reduce'));
  assert.ok(liquid.includes('prefers-contrast:more'));
  assert.ok(liquid.includes('prefers-color-scheme:light) and (prefers-reduced-transparency:reduce'));
  assert.ok(liquid.includes('prefers-color-scheme:light) and (prefers-contrast:more'));
  assert.ok(liquid.includes('background:linear-gradient(145deg,rgba(255,255,255,.82)'));
  assert.ok(liquid.includes('body.dashboard-page[data-hso-theme="liquid-glass"] .account-modal{\n    background:linear-gradient(145deg,rgba(255,255,255,.82)'));
});

test('Liquid Glass pointer response and brief lensing honor accessibility preferences', () => {
  assert.ok(accountScript.includes('installLiquidGlassPointerLighting'));
  assert.ok(accountScript.includes("surface.style.setProperty('--mouse-x'"));
  assert.ok(accountScript.includes("surface.style.setProperty('--mouse-y'"));
  assert.ok(accountScript.includes('function pulseLiquidGlass(surface)'));
  assert.ok(accountScript.includes("displacement.setAttribute('scale', '6')"));
  assert.ok(accountScript.includes("displacement.setAttribute('scale', '0')"));
  assert.ok(accountScript.includes("'(prefers-reduced-motion: reduce)'"));
  assert.ok(accountScript.includes("'(prefers-reduced-transparency: reduce)'"));
  assert.ok(accountScript.includes('(liquidGlass ? 420 : 520)'));
});
