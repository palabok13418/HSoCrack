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
  assert.equal(refreshCalls, 1);
});
