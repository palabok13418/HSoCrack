import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioPlayerStatus } from '@discordjs/voice';
import { AudioService } from '../src/services/audio-player.js';

test('adds a requested track to the end of the queue while another track is playing', async () => {
  const current = { id: 'current', title: 'Current Song', artist: 'Current Artist', duration: 180 };
  const queuedFirst = { id: 'queued-first', title: 'Already Queued', artist: 'Artist', duration: 200 };
  const requested = { id: 'requested', title: 'Requested Song', artist: 'Requested Artist', duration: 190 };
  const state = {
    current,
    queue: [queuedFirst],
    history: [],
    currentStartedAt: Date.now() - 30_000,
    currentPausedAt: null,
  };
  const partyCalls = [];
  let refreshCalls = 0;

  const service = Object.create(AudioService.prototype);
  service.config = { maxQueueLength: 20 };
  service.store = {
    state,
    async update(mutator) {
      mutator(this.state);
    },
  };
  service.player = { state: { status: AudioPlayerStatus.Playing } };
  service.party = {
    control(action, payload) { partyCalls.push({ action, payload }); },
  };
  service.refreshAutoMix = async () => { refreshCalls++; };

  const added = await service.addTrack(requested);

  assert.equal(added, requested);
  assert.equal(state.current, current, 'the current song must keep playing');
  assert.deepEqual(state.queue.map((track) => track.id), ['queued-first', 'requested']);
  assert.equal(partyCalls[0].action, 'queueAdd');
  assert.equal(partyCalls[0].payload.tracks[0].videoId, 'requested');
  assert.equal(refreshCalls, 0, 'adding a queued song must not start heavy AutoMix analysis during live playback');
});


test('preloads the next shared-session stream without running beat analysis during playback', async () => {
  const current = { id: 'current', title: 'Current Song', artist: 'Artist', duration: 240 };
  const remoteNext = { id: 'next-video', title: 'Next Song', artist: 'Next Artist', duration: 180 };
  let streamCalls = 0;
  let analysisCalls = 0;
  const service = Object.create(AudioService.prototype);
  service.store = { state: { current, currentStartedAt: Date.now() - 10000, currentPausedAt: null, queue: [] } };
  service.player = { state: { status: AudioPlayerStatus.Playing } };
  service.autoMix = {
    available: true,
    async getStream(track) { streamCalls++; assert.equal(track.id, 'next-track'); return { url: 'https://stream.example/next' }; },
    async preparePair() { analysisCalls++; throw new Error('Party preload must not run full beat analysis.'); },
  };
  service.addon = {
    async findMatchingTrack() { return { id: 'next-track', title: remoteNext.title, artist: remoteNext.artist, duration: 180 }; },
  };
  service.party = { current: { code: 'ROOM1', queue: { seq: 1, index: -1, items: [remoteNext] } } };
  service.autoMixGeneration = 0;
  service.autoMixTimer = null;
  service.partyAutoMixRefreshTimer = null;
  service.partyAutoMixRefreshKey = null;
  service.partyAutoMixPreparingKey = null;
  service.partyAutoMixPreparedKey = null;
  service.preparedPartyTrack = null;
  service.schedulePartyAutoMixRefresh = () => {};

  assert.equal(await service.refreshAutoMix(), true);
  assert.equal(streamCalls, 1);
  assert.equal(analysisCalls, 0);
  assert.equal(service.preparedPartyTrack.plan, null);
});
