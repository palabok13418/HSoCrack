import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioPlayerStatus } from '@discordjs/voice';
import { AudioService } from '../src/services/audio-player.js';

test('reuses the already matched BitChord queue track when its playback event arrives', async () => {
  const audio = Object.create(AudioService.prototype);
  const prepared = {
    id: 'addon-preloaded-id',
    title: 'Party Next',
    artist: 'Party Artist',
    duration: 195,
  };
  let searches = 0;
  let playStarted = false;
  const store = {
    state: {
      current: { id: 'previous-track', title: 'Previous', artist: 'Artist' },
      currentStartedAt: Date.now(),
      currentPausedAt: null,
    },
  };

  audio.store = store;
  audio.party = { current: { code: 'ABC123' } };
  audio.player = { state: { status: AudioPlayerStatus.Idle } };
  audio.addon = {
    async findMatchingTrack() {
      searches++;
      throw new Error('A prepared party track should avoid another addon search.');
    },
  };
  audio.partyTrackIdentity = null;
  audio.loadedPartyTrackIdentity = null;
  audio.preparedPartyTrack = {
    partyCode: 'ABC123',
    remoteVideoId: 'bitchord-next-id',
    track: prepared,
  };
  audio.clearPartyAutoMixRefresh = () => {};
  audio.playPartyTrack = async (track) => {
    playStarted = true;
    store.state.current = track;
    store.state.currentStartedAt = Date.now();
    audio.player.state.status = AudioPlayerStatus.Playing;
    return true;
  };
  audio.resume = async () => true;
  audio.seek = async () => true;

  const handled = await audio.handlePartyPlayback({
    isPlaying: true,
    positionMs: 0,
    effectivePositionMs: 0,
    startedBy: 'party-member',
    track: {
      videoId: 'bitchord-next-id',
      title: 'Party Next',
      artist: 'Party Artist',
      durationMs: 195000,
    },
  });

  assert.equal(handled, true);
  assert.equal(playStarted, true);
  assert.equal(searches, 0);
  assert.equal(store.state.current.id, 'addon-preloaded-id');
  assert.equal(audio.preparedPartyTrack, null);
});
