import test from 'node:test';
import assert from 'node:assert/strict';
import { BitChordPartyClient } from '../src/services/party-client.js';

function makePartyClient() {
  const store = {
    state: {
      party: {
        code: 'AB12CD',
        token: 'token',
        ownMemberId: 'bot-member',
        members: [],
      },
    },
    async update(mutator) { await mutator(this.state); },
  };
  return { client: new BitChordPartyClient({ server: 'https://party.example', appId: 'test-app', store }), store };
}

function playback({ seq, updatedBy = 'guest-member', startedBy = 'guest-member', isPlaying = true } = {}) {
  return {
    seq,
    updatedBy,
    startedBy,
    isPlaying,
    positionMs: 0,
    effectivePositionMs: 0,
    track: {
      videoId: 'party-video-id',
      title: 'Stay With Me',
      artist: 'Sam Smith',
      durationMs: 190000,
    },
  };
}

test('forwards the current song from a BitChord welcome snapshot', () => {
  const { client } = makePartyClient();
  const events = [];
  client.onPlayback = (state) => events.push(state);
  client.handleFrame({
    type: 'welcome',
    party: {
      members: [],
      playback: playback({ seq: 1 }),
    },
  }, 'AB12CD');

  assert.equal(events.length, 1);
  assert.equal(events[0].track.title, 'Stay With Me');
});

test('forwards new remote party playback states but ignores duplicates and the bot echo', () => {
  const { client } = makePartyClient();
  const events = [];
  client.onPlayback = (state) => events.push(state);

  client.handleFrame({ type: 'state', playback: playback({ seq: 1 }) }, 'AB12CD');
  client.handleFrame({ type: 'state', playback: playback({ seq: 1, isPlaying: false }) }, 'AB12CD');
  client.handleFrame({
    type: 'state',
    playback: playback({ seq: 2, updatedBy: 'bot-member', startedBy: 'bot-member' }),
  }, 'AB12CD');
  client.handleFrame({
    type: 'state',
    playback: playback({ seq: 3, isPlaying: false }),
  }, 'AB12CD');

  assert.deepEqual(events.map((event) => event.seq), [1, 3]);
  assert.equal(events[1].isPlaying, false);
});
