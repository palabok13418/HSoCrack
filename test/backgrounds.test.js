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

test('Cloudflare owns the background build and stages the generated bundles for edge delivery', () => {
  const buildScript = fs.readFileSync(path.join(root, 'cloudflare', 'build-assets.mjs'), 'utf8');
  const cloudflarePackage = JSON.parse(fs.readFileSync(path.join(root, 'cloudflare', 'package.json'), 'utf8'));
  const botPackage = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const workerConfig = fs.readFileSync(path.join(root, 'cloudflare', 'wrangler.jsonc'), 'utf8');
  assert.match(buildScript, /'src', 'web', 'backgrounds', 'manager\.jsx'/);
  assert.match(buildScript, /backgrounds\.bundle\.js/);
  assert.match(buildScript, /publicDirectory/);
  assert.equal(cloudflarePackage.scripts['build:assets'], 'node build-assets.mjs');
  assert.ok(cloudflarePackage.devDependencies.esbuild);
  assert.ok(cloudflarePackage.devDependencies.react);
  assert.ok(cloudflarePackage.devDependencies['react-dom']);
  assert.ok(cloudflarePackage.devDependencies.vgpu);
  for (const dependency of ['esbuild', 'react', 'react-dom', 'vgpu']) {
    assert.equal(botPackage.dependencies[dependency], undefined, dependency + ' must not be installed on Kravn');
  }
  assert.equal(botPackage.scripts.prestart, undefined);
  assert.equal(botPackage.scripts.pretest, undefined);
  assert.match(workerConfig, /"binding": "ASSETS"/);
});
