import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (name) => fs.readFileSync(new URL(name, root), 'utf8');

test('Liquid Glass customization is only available while the theme is equipped', () => {
  const server = read('src/web/server.js');
  const account = read('assets/web/account.js');
  assert.ok(server.includes('id="hso-liquid-glass-settings" data-hso-liquid-glass-settings hidden'));
  for (const key of ['material', 'transparency', 'refraction', 'frost', 'dispersion', 'specular', 'lightAngle', 'cornerRadius', 'spring', 'reduceMotion', 'reduceTransparency', 'increaseContrast']) {
    assert.ok(server.includes('data-hso-liquid-glass-setting="' + key + '"'), key + ' control');
  }
  assert.ok(account.includes('const DEFAULT_LIQUID_GLASS = Object.freeze'));
  assert.ok(account.includes('function normalizeLiquidGlassSettings'));
  assert.ok(account.includes('next.liquidGlass = normalizeLiquidGlassSettings(stored.liquidGlass)'));
  assert.ok(account.includes("liquidGlassSettingsPanel.hidden = appearance.theme !== 'liquid-glass'"));
  assert.ok(account.includes('hso:liquid-glass-settings-change'));
  assert.ok(account.includes('function updateLiquidGlassSetting'));
});

test('Liquid Glass settings update mounted surfaces without replacing their backdrops', () => {
  const system = read('assets/web/liquid-glass-system.js');
  const surfaces = read('assets/web/liquid-glass-components.js');
  const webgl = read('src/web/liquid-glass/integration.jsx');
  const css = read('assets/web/liquid-glass-system.css');
  assert.ok(system.includes('function readGlassSettings'));
  assert.ok(system.includes('function resolveSurfaceSpec'));
  assert.ok(system.includes('existing.surface.setOptics(spec.optics)'));
  assert.ok(system.includes('existing.surface.setRadius(spec.radius)'));
  assert.ok(system.includes("REDUCED_TRANSPARENCY.matches || readGlassSettings().reduceTransparency"));
  assert.ok(surfaces.includes('setOptics(next = {})'));
  assert.ok(surfaces.includes('setRadius(radius)'));
  assert.ok(surfaces.includes('setTintOpacity(opacity)'));
  assert.ok(system.includes('surface.setTintOpacity(spec.tintOpacity)'));
  assert.ok(system.includes('state.surface.setOptics(optics.optics)'));
  assert.ok(system.includes('spring = createSpring(0'));
  assert.ok(system.includes('settings.spring'));
  assert.ok(surfaces.includes('originalBorderRadius'));
  assert.ok(webgl.includes('function readGlassSettings'));
  assert.ok(webgl.includes('function resolveWebGLSpec'));
  assert.ok(webgl.includes('data-hso-liquid-glass-settings'));
  assert.ok(webgl.includes('elasticity={elasticity}'));
  assert.ok(webgl.includes('lightAngle: settings.lightAngle + 90'));
  assert.ok(webgl.includes('saved.appliedBorderRadius'));
  assert.ok(css.includes('data-hso-lg-contrast="true"] .dashboard-card'));
  assert.ok(css.includes('2027 Liquid Glass design system'));
  assert.ok(css.includes('data-hso-lg-material="clear"'));
  assert.ok(css.includes('data-hso-lg-reduced-transparency="true"'));
  assert.ok(css.includes('.liquid-glass-settings[hidden]'));
});
