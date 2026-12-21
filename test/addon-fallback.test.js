import test from 'node:test';
import assert from 'node:assert/strict';
import { AddonChain } from '../src/services/addon-client.js';

test('addon search falls through when the primary source is unavailable', async () => {
  const chain = new AddonChain(['https://primary.example/manifest.json', 'https://fallback-one.example/manifest.json', 'https://fallback-two.example/manifest.json']);
  chain.clients = [
    { search: async () => { throw new Error('ephemera_storage_unavailable'); } },
    { search: async () => [{ id: 'fallback-track', title: 'Its Me', artist: 'ILLIT' }] },
    { search: async () => [] },
  ];
  const results = await chain.search("It's Me", 8);
  assert.equal(results[0].id, 'fallback-track');
  assert.equal(results[0]._addonIndex, 1);
});

test('addon stream retries two fallback sources using provider-specific track IDs', async () => {
  const chain = new AddonChain(['https://primary.example/manifest.json', 'https://fallback-one.example/manifest.json', 'https://fallback-two.example/manifest.json']);
  const calls = [];
  chain.clients = [
    { stream: async () => { throw new Error('ephemera_storage_unavailable'); }, search: async () => [] },
    { search: async () => [{ id: 'wrong', title: 'Other Song', artist: 'ILLIT' }], stream: async () => { throw new Error('should not stream wrong match'); } },
    { search: async () => [{ id: 'correct-fallback-id', title: "It's Me", artist: 'ILLIT' }], stream: async (track) => { calls.push(track.id); return { url: 'https://audio.example/stream.mp3' }; } },
  ];
  const result = await chain.stream({ id: 'ephemera-id', title: "It's Me", artist: 'ILLIT', _addonIndex: 0 });
  assert.equal(result.url, 'https://audio.example/stream.mp3');
  assert.deepEqual(calls, ['correct-fallback-id']);
  assert.equal(chain.lastUsedIndex, 2);
});

test('addon chain reports a clear failure when all three sources fail', async () => {
  const chain = new AddonChain(['https://primary.example/manifest.json', 'https://fallback-one.example/manifest.json', 'https://fallback-two.example/manifest.json']);
  chain.clients = [0, 1, 2].map(() => ({
    search: async () => [{ id: 'x', title: 'Song', artist: 'Artist' }],
    stream: async () => { throw new Error('storage unavailable'); },
  }));
  await assert.rejects(
    chain.stream({ id: 'x', title: 'Song', artist: 'Artist', _addonIndex: 0 }),
    /all configured song sources/i,
  );
});


test('party track lookup finds an exact title and artist on a fallback addon', async () => {
  const chain = new AddonChain([
    'https://primary.example/manifest.json',
    'https://fallback-one.example/manifest.json',
  ]);
  chain.clients = [
    { search: async () => [{ id: 'wrong-id', title: 'Stay With Me (Live)', artist: 'Sam Smith' }] },
    { search: async () => [
      { id: 'wrong-artist', title: 'Stay With Me', artist: 'Calvin Harris', duration: 190 },
      { id: 'correct-id', title: 'Stay With Me', artist: 'Sam Smith', duration: 191 },
    ] },
  ];

  const match = await chain.findMatchingTrack('Stay With Me', 'Sam Smith', { durationMs: 190500 });

  assert.equal(match.id, 'correct-id');
  assert.equal(match._addonIndex, 1);
  assert.equal(chain.lastUsedIndex, 1);
});


test('party lookup retries title-only search when title-plus-artist search misses', async () => {
  const chain = new AddonChain(['https://source.example/manifest.json']);
  const queries = [];
  chain.clients = [{
    search: async (query) => {
      queries.push(query);
      if (query === 'V12 LISA') return [{ id: 'wrong', title: 'V11', artist: 'LISA' }];
      return [{ id: 'v12-id', title: 'V12 (feat. Doja Cat)', artist: 'LISA, Doja Cat', duration: 181 }];
    },
  }];

  const match = await chain.findMatchingTrack('V12', 'LISA', { durationMs: 181000 });
  assert.equal(match.id, 'v12-id');
  assert.deepEqual(queries, ['V12 LISA', 'V12']);
});

test('party lookup skips unavailable addon endpoints and finds a result on the next source', async () => {
  const chain = new AddonChain([
    'https://primary.example/manifest.json',
    'https://fallback-one.example/manifest.json',
    'https://fallback-two.example/manifest.json',
  ]);
  const queries = [];
  chain.clients = [
    { search: async (query) => { queries.push(['source 1', query]); throw new Error('Addon request failed (HTTP 404): HTTP 404.'); } },
    { search: async (query) => { queries.push(['source 2', query]); throw new Error('Addon access denied (HTTP 403).'); } },
    { search: async (query) => { queries.push(['source 3', query]); return [{ id: 'fallback-v12', title: 'V12', artist: 'LISA' }]; } },
  ];

  const match = await chain.findMatchingTrack('V12', 'LISA');
  assert.equal(match.id, 'fallback-v12');
  assert.equal(match._addonIndex, 2);
  assert.deepEqual(queries.map(([source]) => source), ['source 1', 'source 2', 'source 3']);
});


test('live audio repair bounds provider lookups and skips catalogue fallbacks', async () => {
  const chain = new AddonChain([
    'https://primary.example/manifest.json',
    'https://fallback.example/manifest.json',
    'https://unused.example/manifest.json',
  ]);
  const calls = [];
  chain.clients = [
    {
      async stream(_track, options) {
        calls.push(['primary-stream', options]);
        throw new Error('temporary stream failure');
      },
    },
    {
      async search(query, limit, options) {
        calls.push(['fallback-search', query, limit, options]);
        return [{ id: 'fallback-id', title: 'Song', artist: 'Artist' }];
      },
      async stream(track, options) {
        calls.push(['fallback-stream', track.id, options]);
        return { url: 'https://audio.example/repaired.mp3' };
      },
    },
    {
      async search() { calls.push(['unused-search']); return []; },
      async stream() { calls.push(['unused-stream']); throw new Error('must not be reached'); },
    },
  ];

  const result = await chain.stream(
    { id: 'original-id', title: 'Song', artist: 'Artist', _addonIndex: 0 },
    { timeoutMs: 1500, maxRetries: 0, maxSources: 2, includeCatalogFallback: false },
  );

  assert.equal(result.url, 'https://audio.example/repaired.mp3');
  assert.deepEqual(calls, [
    ['primary-stream', { timeoutMs: 1500, maxRetries: 0 }],
    ['fallback-search', 'Song Artist', 8, { timeoutMs: 1500, maxRetries: 0 }],
    ['fallback-stream', 'fallback-id', { timeoutMs: 1500, maxRetries: 0 }],
  ]);
});
