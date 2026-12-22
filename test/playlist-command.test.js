import test from 'node:test';
import assert from 'node:assert/strict';
import { CommandHandler } from '../src/discord/command-handler.js';

test('keeps the first playlist match first and adds the remaining matches as a shuffled tail', async () => {
  const sourceTracks = [
    { title: 'First song', artist: 'Artist one', durationSeconds: 180 },
    { title: 'Second song', artist: 'Artist two', durationSeconds: 190 },
    { title: 'Third song', artist: 'Artist three', durationSeconds: 200 },
  ];
  const addedBatches = [];
  const progressMessages = [];
  const handler = Object.create(CommandHandler.prototype);
  Object.assign(handler, {
    config: { maxQueueLength: 100 },
    store: { state: { queue: [], current: null } },
    playlistResolver: {
      async resolve(url, options) {
        assert.equal(url, 'https://open.spotify.com/playlist/1234567890');
        assert.equal(options.limit, 101);
        return {
          provider: 'Spotify',
          title: 'Test playlist',
          tracks: sourceTracks,
          truncated: false,
        };
      },
    },
    addon: {
      async findMatchingTrack(title, artist, options) {
        const source = sourceTracks.find((track) => track.title === title);
        assert.ok(source);
        assert.equal(artist, source.artist);
        assert.equal(options.durationMs, source.durationSeconds * 1000);
        return { id: title.toLowerCase().replaceAll(' ', '-'), title, artist };
      },
    },
    audio: {
      player: { state: { status: 'idle' } },
      speakingDirect: false,
      async addTracks(tracks) {
        addedBatches.push(tracks);
        return { added: tracks.length, skipped: 0, startedTrack: tracks[0], queueLength: tracks.length - 1 };
      },
    },
  });
  const interaction = {
    async editReply(payload) { progressMessages.push(payload); },
  };

  const result = await handler.importPlaylist(interaction, 'https://open.spotify.com/playlist/1234567890');

  assert.equal(addedBatches.length, 1);
  assert.equal(addedBatches[0][0].title, 'First song');
  assert.deepEqual(
    addedBatches[0].slice(1).map((track) => track.title).sort(),
    ['Second song', 'Third song'],
  );
  assert.match(result, /Imported \*\*Test playlist\*\* from \*\*Spotify\*\*/);
  assert.match(result, /Added 3 playlist track\(s\)/);
  assert.ok(progressMessages.length >= 1);
});
