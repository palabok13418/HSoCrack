import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { createWebServer, WebStore } from '../src/web/server.js';

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return 'http://127.0.0.1:' + server.address().port;
}

test('Music lyrics lookup requires a session and respects the saved provider order', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-music-lyrics-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const user = { discordId: '78901234567890193', username: 'lyrics-member' };
  const session = 'music-lyrics-session-token';
  const providerOrder = ['LRCLIB (LYRICSFILE FORMAT)', 'lrc.red', 'BetterLyrics'];
  store.saveUser(user);
  store.saveUser({ discordId: user.discordId, audioSettings: { lyricProviders: providerOrder } });
  store.createSession(session, user.discordId);

  let receivedTrack = null;
  let receivedOptions = null;
  const lyricMixerService = {
    async fetchTrack(track, options) {
      receivedTrack = track;
      receivedOptions = options;
      return {
        provider: 'LRCLIB (LYRICSFILE FORMAT)',
        timingFormat: 'line-synced',
        tokens: [
          { text: 'First', startMs: 0, endMs: 900, lineIndex: 0, endsWord: true },
          { text: 'line', startMs: 900, endMs: 1800, lineIndex: 0, endsWord: true },
          { text: 'Second line', startMs: 2000, endMs: 3200, lineIndex: 1, endsWord: true },
          { text: 'Third line', startMs: 3400, endMs: 4700, lineIndex: 2, endsWord: true },
        ],
      };
    },
  };
  const server = createWebServer({
    env: {},
    store,
    lyricMixerService,
    logger: { info() {}, warn() {} },
  });
  const base = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const unauthorized = await fetch(base + '/api/music/lyrics', {
    method: 'POST',
    headers: { 'content-type': 'application/json', Origin: base },
    body: JSON.stringify({ title: 'Example song', artist: 'Example artist' }),
  });
  assert.equal(unauthorized.status, 401);

  const response = await fetch(base + '/api/music/lyrics', {
    method: 'POST',
    headers: {
      Cookie: '__Host-hso_session=' + session,
      Origin: base,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      trackId: 'spotify-track-1',
      title: 'Example song',
      artist: 'Example artist',
      album: 'Example album',
      durationSeconds: 180,
    }),
  });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.ok, true);
  assert.equal(payload.provider, 'LRCLIB (LYRICSFILE FORMAT)');
  assert.deepEqual(payload.lines.map((line) => line.text), ['First line', 'Second line', 'Third line']);
  assert.deepEqual(receivedOptions.providerOrder, providerOrder);
  assert.equal(receivedTrack.title, 'Example song');
  assert.equal(receivedTrack.artist, 'Example artist');
  assert.equal(receivedTrack.duration, 180);
});
