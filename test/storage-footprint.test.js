import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

test('large optional runtimes are kept out of the default Kravn install', () => {
  const featurePackages = [
    '@lightpanda/browser',
    'puppeteer-core',
    'onnxruntime-node',
    'sherpa-onnx-node',
  ];

  for (const name of featurePackages) {
    assert.equal(packageJson.dependencies?.[name], undefined, name + ' must not be a core dependency');
    assert.equal(packageJson.optionalDependencies?.[name], undefined, name + ' must not install automatically');
  }

  assert.match(packageJson.scripts['install:jupiter-browser'], /@lightpanda\/browser@2\.0\.5/);
  assert.match(packageJson.scripts['install:jupiter-browser'], /puppeteer-core@26\.3\.0/);
  assert.match(packageJson.scripts['install:automix-runtime'], /onnxruntime-node@1\.31\.1/);
  assert.match(packageJson.scripts['install:voice-runtime'], /sherpa-onnx-node@2\.0\.4/);

  for (const script of [
    'install:jupiter-browser',
    'install:automix-runtime',
    'install:voice-runtime',
  ]) {
    assert.match(packageJson.scripts[script], /--no-save/);
    assert.match(packageJson.scripts[script], /--no-package-lock/);
    assert.match(packageJson.scripts[script], /--omit=dev/);
  }
});

test('safe package and cache cleanup has an explicit command', () => {
  assert.equal(packageJson.scripts['storage:clean-cache'], 'npm cache clean --force');
  assert.equal(packageJson.scripts['storage:trim'], 'npm prune --omit=dev && npm cache clean --force');
});
