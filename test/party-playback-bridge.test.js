import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioPlayerStatus } from '@discordjs/voice';
import { AudioService } from '../src/services/audio-player.js';
import { BitChordPartyClient } from '../src/services/party-client.js';

function makeAudioService() {
  const service = Object.create(AudioService.prototype);
  const matched = {
    id: 'addon-track-id',
    title: 'Stay With Me',
    artist: 'Sam Smith',
    duration: 190,
    _addonIndex: 1,
  };
  const calls = { lookup: [], play: [], pause: [], resume: [], seek: [] };
  service.store = {
    state: {
      current: null,
      currentStartedAt: null,
      currentPausedAt: null,
      queue: [],
      history: [],
    },
    async update(mutator) { await mutator(this.state); },
  };
  service.addon = {
    async findMatchingTrack(title, artist, options) {
      calls.lookup.push({ title, artist, options });
      return matched;
    },
  };
  service.player = { state: { status: AudioPlayerStatus.Idle } };
  service.party = {};
  service.partyTrackIdentity = null;
  service.loadedPartyTrackIdentity = null;
  service.playPartyTrack = async (track, options) => {
    calls.play.push({ track, options });
    service.store.state.current = track;
    service.store.state.currentStartedAt = Date.now() - options.positionMs;
    service.player.state.status = AudioPlayerStatus.Playing;
    return true;
  };
  service.pause = async (options) => {
    calls.pause.push(options);
    service.store.state.currentPausedAt = Date.now();
    service.player.state.status = AudioPlayerStatus.Paused;
    return true;
  };
  service.resume = async (options) => {
    calls.resume.push(options);
    const pausedAt = service.store.state.currentPausedAt;
    if (pausedAt) service.store.state.currentStartedAt += Date.now() - pausedAt;
    service.store.state.currentPausedAt = null;
    service.player.state.status = AudioPlayerStatus.Playing;
    return true;
  };
  service.seek = async (seconds, options) => {
    calls.seek.push({ seconds, options });
    service.store.state.currentStartedAt = Date.now() - seconds * 1000;
    service.store.state.currentPausedAt = null;
    return true;
  };
  return { service, calls, matched };
}

function partyPlayback(overrides = {}) {
  return {
    seq: 1,
    startedBy: 'phone-member',
    updatedBy: 'phone-member',
    isPlaying: true,
    positionMs: 0,
    effectivePositionMs: 0,
    track: {
      videoId: 'bitchord-video-id',
      title: 'Stay With Me',
      artist: 'Sam Smith',
      durationMs: 190000,
    },
    ...overrides,
  };
}

test('finds and plays a BitChord party track in Discord using its title and artist', async () => {
  const { service, calls, matched } = makeAudioService();
  const playback = partyPlayback({ effectivePositionMs: 42000 });

  const handled = await service.handlePartyPlayback(playback);

  assert.equal(handled, true);
  assert.deepEqual(calls.lookup, [{
    title: 'Stay With Me',
    artist: 'Sam Smith',
    options: { durationMs: 190000 },
  }]);
  assert.equal(calls.play[0].track, matched);
  assert.equal(calls.play[0].options.positionMs, 42000);
  assert.equal(service.loadedPartyTrackIdentity.includes('bitchord-video-id'), true);
});

test('mirrors BitChord pause, resume, and seek without sending the changes back to the party', async () => {
  const { service, calls } = makeAudioService();
  const initial = partyPlayback();
  await service.handlePartyPlayback(initial);

  await service.handlePartyPlayback(partyPlayback({
    seq: 2,
    isPlaying: false,
    positionMs: 0,
    effectivePositionMs: 0,
  }));
  assert.equal(calls.pause.length, 1);
  assert.deepEqual(calls.pause[0], { syncParty: false });
  assert.equal(calls.seek.length, 0);

  await service.handlePartyPlayback(partyPlayback({
    seq: 3,
    isPlaying: true,
    positionMs: 30000,
    effectivePositionMs: 30000,
  }));
  assert.equal(calls.resume.length, 1);
  assert.deepEqual(calls.resume[0], { syncParty: false });
  assert.equal(calls.seek.length, 1);
  assert.equal(calls.seek[0].seconds, 30);
  assert.deepEqual(calls.seek[0].options, { syncParty: false });
});


test('restarts the mirrored party track if Discord playback unexpectedly becomes idle', async () => {
  const { service, calls } = makeAudioService();
  const state = partyPlayback();
  await service.handlePartyPlayback(state);
  assert.equal(calls.play.length, 1);

  service.store.state.current = null;
  service.store.state.currentStartedAt = null;
  service.player.state.status = AudioPlayerStatus.Idle;
  await service.handlePartyPlayback({ ...state, seq: 2, effectivePositionMs: 25000 });

  assert.equal(calls.lookup.length, 2);
  assert.equal(calls.play.length, 2);
  assert.equal(calls.play[1].options.positionMs, 25000);
});


function makePartyClient(onPlayback, ownMemberId = 'bot-member') {
  const store = {
    state: {
      party: { code: 'ROOM42', ownMemberId },
    },
    async update(mutator) { await mutator(this.state); },
  };
  const party = new BitChordPartyClient({
    server: 'https://party.example',
    appId: 'test-app',
    store,
  });
  party.onPlayback = onPlayback;
  return party;
}

function waitForRelay() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

test('forwards a remote party playback update and only records its sequence after success', async () => {
  let finish;
  let calls = 0;
  const party = makePartyClient(() => {
    calls++;
    return new Promise((resolve) => { finish = resolve; });
  });
  const playback = partyPlayback({ seq: 10 });

  assert.equal(party.forwardPlayback(playback, 'ROOM42'), true);
  await waitForRelay();
  assert.equal(calls, 1);
  assert.equal(party.lastPlaybackSeqByParty.has('ROOM42'), false);
  assert.equal(party.forwardPlayback(playback, 'ROOM42'), false, 'duplicate in-flight frames must not start a second stream');

  finish(true);
  await waitForRelay();
  assert.equal(party.lastPlaybackSeqByParty.get('ROOM42'), 10);
  assert.equal(party.inFlightPlaybackSeqByParty.has('ROOM42'), false);
});

test('retries the same party playback sequence after addon or stream startup fails', async () => {
  let calls = 0;
  const party = makePartyClient(async () => {
    calls++;
    if (calls === 1) throw new Error('temporary addon stream failure');
    return true;
  });
  const playback = partyPlayback({ seq: 12 });

  assert.equal(party.forwardPlayback(playback, 'ROOM42'), true);
  await waitForRelay();
  assert.equal(party.lastPlaybackSeqByParty.has('ROOM42'), false);

  assert.equal(party.forwardPlayback(playback, 'ROOM42'), true);
  await waitForRelay();
  assert.equal(calls, 2);
  assert.equal(party.lastPlaybackSeqByParty.get('ROOM42'), 12);
});

test('does not echo the bot own party playback back into its local audio player', () => {
  let calls = 0;
  const party = makePartyClient(() => { calls++; return true; });
  const playback = partyPlayback({
    seq: 15,
    startedBy: 'bot-member',
    updatedBy: 'bot-member',
  });

  assert.equal(party.forwardPlayback(playback, 'ROOM42'), false);
  assert.equal(party.lastPlaybackSeqByParty.get('ROOM42'), 15);
  assert.equal(calls, 0);
});
