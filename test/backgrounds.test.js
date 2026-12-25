import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceDirectory = path.join(root, 'src', 'web', 'backgrounds');
const sourceFiles = [
  'Antigravity.jsx',
  'AeroShards.jsx',
  'CRTWarp.jsx',
  'GradientWaves.jsx',
  'FaultyTerminal.jsx',
];

test('all supplied background renderers are present without pointer or click listeners', () => {
  for (const file of sourceFiles) {
    const source = fs.readFileSync(path.join(sourceDirectory, file), 'utf8');
    assert.ok(source.length > 1000, file + ' source is present');
    assert.doesNotMatch(
      source,
      /(?:window|document(?:\.documentElement)?|canvas|container)\.addEventListener\(['"](?:pointermove|pointerdown|pointerup|pointercancel|pointerleave|mousemove|mousedown|click)['"]/,
      file + ' must not register pointer or click handlers'
    );
  }
});

test('background manager exposes the five supplied effects and keeps Heatwave as default', () => {
  const manager = fs.readFileSync(path.join(sourceDirectory, 'manager.jsx'), 'utf8');
  for (const background of ['antigravity', 'aero-shards', 'crt-warp', 'gradient-waves', 'faulty-terminal']) {
    assert.ok(manager.includes(background), background + ' is registered');
  }
  assert.match(manager, /selected === 'heatwave'/);
  assert.match(manager, /hso:background-change/);
  const css = fs.readFileSync(path.join(sourceDirectory, 'backgrounds.css'), 'utf8');
  assert.match(css, /pointer-events:\s*none/);
});

test('the browser background bundle and stylesheet are generated for dashboard delivery', () => {
  for (const file of ['backgrounds.bundle.js', 'backgrounds.bundle.css']) {
    const asset = path.join(root, 'assets', 'web', file);
    assert.ok(fs.existsSync(asset), file + ' exists after the pretest build');
    assert.ok(fs.statSync(asset).size > 0, file + ' is non-empty');
  }
});
