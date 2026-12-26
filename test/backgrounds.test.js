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

test('background manager lazy-loads every ReactBits renderer independently', () => {
  const manager = fs.readFileSync(path.join(sourceDirectory, 'manager.jsx'), 'utf8');
  for (const [name, file] of [['antigravity', 'Antigravity'], ['aero-shards', 'AeroShards'], ['crt-warp', 'CRTWarp'], ['gradient-waves', 'GradientWaves'], ['faulty-terminal', 'FaultyTerminal'], ['iridescence', 'Iridescence']]) {
    const key = name.includes('-') ? "'" + name + "'" : name;
    assert.ok(manager.includes(key + ": React.lazy(() => import('./" + file + ".jsx'))"), file + ' lazy import');
  }
  assert.doesNotMatch(manager, /import (Antigravity|AeroShards|CRTWarp|GradientWaves|FaultyTerminal|Iridescence) from/);
  assert.match(manager, /class BackgroundErrorBoundary extends React.Component/);
  assert.match(manager, /componentDidCatch/);
});

test('background manager supplies layout when generated styles are missing', () => {
  const manager = fs.readFileSync(path.join(sourceDirectory, 'manager.jsx'), 'utf8');
  const server = fs.readFileSync(path.join(root, 'src', 'web', 'server.js'), 'utf8');
  for (const selector of ['.hso-background-effect', '.hso-background-effect canvas', '.antigravity', '.aero-shards', '.crt-warp-container', '.gradient-waves-container', '.faulty-terminal-container', '.iridescence-container']) {
    assert.ok(manager.includes(selector) || server.includes(selector), selector + ' fallback');
  }
  assert.match(manager, /hso-background-layout-fallbacks/);
  assert.match(manager, /hsoBackgroundManager/);
  assert.match(manager, /hsoBackgroundStatus/);
});
test('background manager exposes all six supplied effects and keeps Heatwave as default', () => {
  const manager = fs.readFileSync(path.join(sourceDirectory, 'manager.jsx'), 'utf8');
  for (const background of ['antigravity', 'aero-shards', 'crt-warp', 'gradient-waves', 'faulty-terminal']) {
    assert.ok(manager.includes(background), background + ' is registered');
  }
  assert.match(manager, /selected === 'heatwave'/);
  assert.match(manager, /hso:background-change/);
  const css = fs.readFileSync(path.join(sourceDirectory, 'backgrounds.css'), 'utf8');
  assert.match(css, /pointer-events:\s*none/);
});


test("all ReactBits backgrounds share Heatwave's Stockton-time color palettes", () => {
  const manager = fs.readFileSync(path.join(sourceDirectory, 'manager.jsx'), 'utf8');
  const paletteModule = fs.readFileSync(path.join(root, 'assets', 'web', 'heatwave-palette.js'), 'utf8');
  assert.match(manager, /heatwave-palette\.js/);
  assert.match(manager, /getStocktonAppearanceAt\(new Date\(\), currentWeather\)/);
  assert.match(manager, /window\.setInterval\([\s\S]*?15000\)/);
  assert.ok(manager.includes("props = { colors, colorMode: 'flow'"));
  assert.ok(manager.includes('props = { shardColor: colors[2], accentColor: colors[4]'));
  assert.ok(manager.includes("props = { color: colors[3], backgroundColor: 'transparent'"));
  assert.ok(manager.includes('props = { horizonColor: colors[1], waveColor: colors[3], crestColor: colors[4]'));
  assert.ok(manager.includes('props = { tint: colors[3]'));
  assert.ok(manager.includes('props = { color: colors[3], mouseReact: false, clickSwirl: false }'));
  assert.match(paletteModule, /export const STOCKTON_PALETTES/);
  assert.match(paletteModule, /export function getStocktonAppearanceAt/);
  assert.match(paletteModule, /export function getStocktonMinuteOfDay/);
  assert.match(paletteModule, /export function getStocktonSunTimes/);
  assert.match(paletteModule, /export function getStocktonTimePhase/);
  assert.match(paletteModule, /export function stocktonWeatherPaletteCategory/);
});

test('Aero Shards prepares every WGSL shader for the vgpu ShaderSource v2 API', () => {
  const aero = fs.readFileSync(path.join(sourceDirectory, 'AeroShards.jsx'), 'utf8');
  assert.ok(aero.includes("import { prepareShader } from '@vgpu/wgsl/prepare';"));
  assert.ok(aero.includes('const shaderSources = Object.freeze({'));
  const shaders = [
    ['shard', 'SHARD_SHADER'],
    ['shadow', 'SHADOW_SHADER'],
    ['marker', 'MARKER_SHADER'],
    ['prefilter', 'PREFILTER_SHADER'],
    ['downsample', 'DOWNSAMPLE_SHADER'],
    ['blur', 'BLUR_SHADER'],
    ['finish', 'FINISH_SHADER'],
    ['layerBlur', 'LAYER_BLUR_SHADER'],
    ['composite', 'COMPOSITE_SHADER'],
  ];
  assert.equal((aero.match(/prepareShader\(/g) || []).length, shaders.length);
  for (const [name, shader] of shaders) {
    assert.ok(aero.includes(`${name}: prepareShader(${shader})`), shader + ' is prepared');
    assert.ok(!aero.includes(`shader: ${shader}`), shader + ' is never passed to draw() as raw WGSL');
  }
  for (const [name, shader] of shaders.filter(([name]) => !['prefilter', 'downsample'].includes(name))) {
    assert.ok(aero.includes(`shader: shaderSources.${name}`), shader + ' draw uses its prepared artifact');
  }
  assert.ok(
    aero.includes('shader: index === 0 ? shaderSources.prefilter : shaderSources.downsample'),
    'bloom prefilter and downsample draws use their prepared artifacts'
  );
});

test('Node CI builds and commits the ReactBits browser assets for static-serving hosts', () => {
  const ignore = fs.readFileSync(path.join(root, '.gitignore'), 'utf8');
  const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'node-checks.yml'), 'utf8');
  assert.equal(ignore.split('\n').includes('/assets/web/backgrounds.bundle.js'), false);
  assert.equal(ignore.split('\n').includes('/assets/web/backgrounds.bundle.css'), false);
  assert.match(workflow, /Build the standalone ReactBits background bundle/);
  const pagesWorkflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'jekyll-gh-pages.yml'), 'utf8');
  assert.ok(pagesWorkflow.includes('@vgpu/wgsl@0.7.1'));
  assert.ok(workflow.includes('@vgpu/wgsl@0.7.1'));
  assert.ok(workflow.includes('test -s assets/web/backgrounds.bundle.js'));
  assert.ok(workflow.includes('git add assets/web/liquid-glass-webgl.js assets/web/backgrounds.bundle.js assets/web/backgrounds.bundle.css'));
  assert.ok(workflow.includes('build(web): update standalone browser bundles'));
});
test('Cloudflare and Docker compile supplied background bundles without production frontend dependencies', () => {
  const buildScript = fs.readFileSync(path.join(root, 'cloudflare', 'build-assets.mjs'), 'utf8');
  const cloudflarePackage = JSON.parse(fs.readFileSync(path.join(root, 'cloudflare', 'package.json'), 'utf8'));
  const botPackage = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const workerConfig = fs.readFileSync(path.join(root, 'cloudflare', 'wrangler.jsonc'), 'utf8');
  const dockerfile = fs.readFileSync(path.join(root, 'Dockerfile'), 'utf8');
  assert.match(buildScript, /'src', 'web', 'backgrounds', 'manager\.jsx'/);
  assert.match(buildScript, /backgrounds\.bundle\.js/);
  assert.match(buildScript, /publicDirectory/);
  assert.equal(cloudflarePackage.scripts['build:assets'], 'node build-assets.mjs');
  assert.ok(cloudflarePackage.devDependencies.esbuild);
  assert.ok(cloudflarePackage.devDependencies.react);
  assert.ok(cloudflarePackage.devDependencies['react-dom']);
  assert.ok(cloudflarePackage.devDependencies.vgpu);
  assert.equal(cloudflarePackage.devDependencies['@vgpu/wgsl'], cloudflarePackage.devDependencies.vgpu);
  assert.ok(dockerfile.includes('npm install --prefix /tmp/hso-background-build'));
  assert.ok(dockerfile.includes("printf '%s' '{\"private\":true"));
  assert.ok(dockerfile.includes('esbuild@0.28.2 react@19.3.1 react-dom@19.3.1 vgpu@0.7.1 @vgpu/wgsl@0.7.1'));
  assert.ok(dockerfile.includes('NODE_PATH=/tmp/hso-background-build/node_modules'));
  assert.ok(dockerfile.includes('src/web/backgrounds/manager.jsx'));
  assert.ok(dockerfile.includes('--outdir=assets/web --entry-names=backgrounds.bundle'));
  assert.ok(dockerfile.includes('test -s assets/web/backgrounds.bundle.js'));
  assert.ok(dockerfile.includes('test -s assets/web/backgrounds.bundle.css'));
  assert.ok(dockerfile.includes('rm -rf /tmp/hso-background-build'));
  for (const dependency of ['esbuild', 'react', 'react-dom', 'vgpu']) {
    assert.equal(botPackage.dependencies[dependency], undefined, dependency + ' must not be installed on Kravn');
  }
  assert.equal(botPackage.scripts.prestart, undefined);
  assert.equal(botPackage.scripts.pretest, undefined);
  assert.match(workerConfig, /"binding": "ASSETS"/);
});
