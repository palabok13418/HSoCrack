import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8');

test('declares a Node.js-only entry point and Kravn-supported Node versions', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.main, 'scripts/start.js');
  assert.equal(pkg.scripts.start, 'node scripts/start.js');
  assert.match(pkg.engines.node, /22\.23\.4/);
  assert.match(pkg.engines.node, /24\.12/);
  assert.ok(fs.existsSync(path.join(root, pkg.main)));
});

test('does not require a Python runtime or Python bridge files', () => {
  assert.equal(fs.existsSync(path.join(root, 'requirements.txt')), false);
  assert.equal(fs.existsSync(path.join(root, 'scripts', 'ytmusic_provider.py')), false);
  assert.equal(fs.existsSync(path.join(root, 'src', 'services', 'ytmusic-client.js')), false);
});

test('keeps high-memory optional features disabled in the sample Kravn configuration', () => {
  const env = read('.env.example');
  assert.match(env, /^AUTOMIX_ENABLED=false$/m);
  assert.match(env, /^VOICE_COMMANDS_ENABLED=false$/m);
  assert.match(env, /^BOT_ROLES_CHANNEL_ID=1585217452701130833$/m);
});
