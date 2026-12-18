import test from 'node:test';
import assert from 'node:assert/strict';
import { AddonChain } from '../src/services/addon-client.js';

function fakeClient({ name, tracks = true, failAt = '' }) {
  return {
    async manifest() {
      if (failAt === 'manifest') throw new Error('manifest unavailable');
      return { id: name.toLowerCase(), name, version: '1.2.3' };
    },
    async search() {
      if (failAt === 'search') throw new Error('search denied');
      return tracks ? [{ id: 'track-id', title: 'Test Song', artist: 'Test Artist' }] : [];
    },
    async stream() {
      if (failAt === 'stream') throw new Error('stream endpoint failed');
      return { url: 'https://audio.example/stream' };
    },
  };
}

test('tests manifest, search, and stream resolution separately for all three addon slots', async () => {
  const chain = Object.create(AddonChain.prototype);
  chain.clients = [fakeClient({ name: 'Primary' }), fakeClient({ name: 'Fallback One', failAt: 'stream' })];
  const results = await chain.testAll({ query: 'Test Song Test Artist' });
  assert.deepEqual(results.map((item) => item.status), ['pass', 'failed', 'not-configured']);
  assert.equal(results[0].stage, 'stream');
  assert.equal(results[0].name, 'Primary');
  assert.equal(results[1].stage, 'stream');
  assert.match(results[1].detail, /stream endpoint failed/);
  assert.equal(results[2].index, 3);
});

test('reports an addon as reachable when manifest and search respond but no song matches', async () => {
  const chain = Object.create(AddonChain.prototype);
  chain.clients = [fakeClient({ name: 'Empty Search', tracks: false })];
  const [result] = await chain.testAll();
  assert.equal(result.status, 'reachable');
  assert.equal(result.stage, 'search');
});
