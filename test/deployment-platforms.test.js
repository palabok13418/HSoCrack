import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('DeployVera guide documents Docker port, durable state and one active bot host', () => {
  const guide = fs.readFileSync(path.join(root, 'deploy', 'DEPLOYVERA.md'), 'utf8');
  assert.match(guide, /Dockerfile/);
  assert.match(guide, /10000/);
  assert.match(guide, /persistent volume/i);
  assert.match(guide, /STATE_FILE/);
  assert.match(guide, /WEB_APP_DATA_FILE/);
  assert.match(guide, /Only one provider/i);
});

test('Belmo guide documents API service, rolling-deploy singleton risk and durable state', () => {
  const guide = fs.readFileSync(path.join(root, 'deploy', 'BELMO.md'), 'utf8');
  assert.match(guide, /one API service/i);
  assert.match(guide, /zero-downtime/i);
  assert.match(guide, /both API containers/i);
  assert.match(guide, /STATE_FILE/);
  assert.match(guide, /WEB_APP_DATA_FILE/);
  assert.match(guide, /not implemented/i);
});

test('all deployment guides share the root Docker deployment model', () => {
  const dockerfile = fs.readFileSync(path.join(root, 'Dockerfile'), 'utf8');
  assert.match(dockerfile, /EXPOSE 10000/);
  for (const file of ['RENDER.md', 'DEPLOYVERA.md', 'BELMO.md', 'DEPLEXO.md']) {
    const guide = fs.readFileSync(path.join(root, 'deploy', file), 'utf8');
    assert.match(guide, /Dockerfile/);
  }
});

test('Deplexo selects the root Dockerfile and writes both stores to its persistent volume', () => {
  const platform = fs.readFileSync(path.join(root, 'deplexo.yaml'), 'utf8');
  const dockerfile = fs.readFileSync(path.join(root, 'Dockerfile'), 'utf8');
  const guide = fs.readFileSync(path.join(root, 'deploy', 'DEPLEXO.md'), 'utf8');
  assert.match(platform, /framework: dockerfile/);
  assert.match(platform, /dockerfile: Dockerfile/);
  assert.match(platform, /port: 10000/);
  assert.match(dockerfile, /ENV STATE_FILE=\/data\/state\.json/);
  assert.match(dockerfile, /ENV WEB_APP_DATA_FILE=\/data\/webapp\.json/);
  assert.match(guide, /read-only/i);
  assert.ok(guide.includes('/data'));
  assert.match(guide, /Generated \(Node\)/);
  assert.ok(guide.includes('WEB_DISCORD_REDIRECT_URI=https://hsocrack.de.deplexo.com'));
  assert.match(guide, /use only this Discord OAuth2 redirect URI/i);
  assert.match(guide, /one-time[\s\S]*state[\s\S]*PKCE/i);
});
