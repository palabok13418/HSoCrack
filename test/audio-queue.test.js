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


test('adds a playlist as one ordered batch and starts its first track when idle', async () => {
  const state = { current: null, queue: [], history: [] };
  const service = Object.create(AudioService.prototype);
  service.config = { maxQueueLength: 2 };
  service.store = { state, async update(mutator) { mutator(this.state); } };
  service.player = { state: { status: AudioPlayerStatus.Idle } };
  service.speakingDirect = false;
  service.party = { syncQueue() { assert.fail('idle playback should use playNext instead'); } };
  service.playNext = async () => { state.current = state.queue.shift() || null; };
  const tracks = [
    { id: 'first', title: 'First song', artist: 'Artist' },
    { id: 'second', title: 'Second song', artist: 'Artist' },
    { id: 'third', title: 'Third song', artist: 'Artist' },
    { id: 'fourth', title: 'Fourth song', artist: 'Artist' },
  ];

  const result = await service.addTracks(tracks);

  assert.equal(result.added, 3);
  assert.equal(result.skipped, 1);
  assert.equal(state.current.id, 'first');
  assert.deepEqual(state.queue.map((track) => track.id), ['second', 'third']);
});

test('appends playlist batches after the existing queue without interrupting playback', async () => {
  const current = { id: 'current', title: 'Current song', artist: 'Artist' };
  const alreadyQueued = { id: 'already-queued', title: 'Already queued', artist: 'Artist' };
  const state = { current, queue: [alreadyQueued], history: [] };
  let synced = 0;
  const service = Object.create(AudioService.prototype);
  service.config = { maxQueueLength: 3 };
  service.store = { state, async update(mutator) { mutator(this.state); } };
  service.player = { state: { status: AudioPlayerStatus.Playing } };
  service.speakingDirect = false;
  service.party = { syncQueue() { synced++; } };

  const result = await service.addTracks([
    { id: 'playlist-one', title: 'Playlist one', artist: 'Artist' },
    { id: 'playlist-two', title: 'Playlist two', artist: 'Artist' },
    { id: 'playlist-three', title: 'Playlist three', artist: 'Artist' },
  ]);

  assert.equal(result.added, 2);
  assert.equal(result.skipped, 1);
  assert.equal(state.current, current);
  assert.deepEqual(state.queue.map((track) => track.id), ['already-queued', 'playlist-one', 'playlist-two']);
  assert.equal(synced, 1);
});
