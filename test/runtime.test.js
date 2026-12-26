import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8');

test('declares a Node.js-only bot entry point and supported Node.js runtime ranges', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.main, 'scripts/start.js');
  assert.equal(pkg.scripts.start, 'node scripts/start.js');
  assert.match(pkg.engines.node, /22\\.24\\.0/);
  assert.match(pkg.engines.node, /24\\.24\\.0/);
  assert.match(pkg.engines.node, /26\\.15\\.1/);
  assert.ok(fs.existsSync(path.join(root, pkg.main)));
});

test('Render runs one persistent Discord bot and stores only bot state locally', () => {
  const blueprint = read('render.yaml');
  const dockerfile = read('Dockerfile');
  const startup = read('scripts/start.js');
  assert.match(blueprint, /type: web/);
  assert.match(blueprint, /runtime: docker/);
  assert.ok(blueprint.includes('healthCheckPath: /healthz'));
  assert.ok(blueprint.includes('mountPath: /var/data'));
  assert.ok(blueprint.includes('key: STATE_FILE') && blueprint.includes('value: /var/data/state.json'));
  assert.doesNotMatch(blueprint, /WEB_APP_DATA_FILE|WEB_CLOUDFLARE_PROXY_SECRET|WEB_POST_QUANTUM_ENCRYPTION_SEED/);
  assert.match(startup, /createServer/);
  assert.match(startup, /service: 'hsocrack-bot'/);
  assert.equal(startup.includes('../src/web/server.js'), false);
  assert.match(dockerfile, /chromium/);
  assert.ok(dockerfile.includes('PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium'));
  assert.match(dockerfile, /puppeteer-core@26\\.3\\.0/);
  assert.ok(dockerfile.includes('FFMPEG_PATH=/usr/bin/ffmpeg'));
});

test('does not require a Python runtime or Python bridge files', () => {
  assert.equal(fs.existsSync(path.join(root, 'requirements.txt')), false);
  assert.equal(fs.existsSync(path.join(root, 'scripts', 'ytmusic_provider.py')), false);
  assert.equal(fs.existsSync(path.join(root, 'src', 'services', 'ytmusic-client.js')), false);
});

test('keeps high-memory optional features disabled in the Render starter configuration', () => {
  const env = read('.env.example');
  assert.match(env, /^AUTOMIX_ENABLED=false$/m);
  assert.match(env, /^VOICE_COMMANDS_ENABLED=false$/m);
  assert.match(env, /^BOT_ROLES_CHANNEL_ID=1585217452701130833$/m);
});
