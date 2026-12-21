import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioPlayerStatus } from '@discordjs/voice';
import { AudioService, buildTrackRepeatFallbackPlan, isAutoMixIncomingValid } from '../src/services/audio-player.js';
import { planBeatMatchedTransition } from '../src/services/automix.js';

test('accepts the current track as AutoMix incoming audio in track-repeat mode', () => {
  const current = { id: 'repeat-me', title: 'Repeat Me' };
  const state = { current, queue: [], loopMode: 'track' };
  assert.equal(isAutoMixIncomingValid(state, current, current), true);
});

test('does not treat the current track as an incoming track when repeat is off', () => {
  const current = { id: 'current' };
  const state = { current, queue: [], loopMode: 'off' };
  assert.equal(isAutoMixIncomingValid(state, current, current), false);
});

test('keeps normal queued-track validation unchanged', () => {
  const current = { id: 'current' };
  const next = { id: 'next' };
  assert.equal(isAutoMixIncomingValid({ current, queue: [next], loopMode: 'off' }, current, next), true);
  assert.equal(isAutoMixIncomingValid({ current, queue: [{ id: 'other' }], loopMode: 'off' }, current, next), false);
});

test('changing repeat mode immediately requests a fresh AutoMix plan', async () => {
  const state = { loopMode: 'off' };
  let refreshCount = 0;
  const service = Object.create(AudioService.prototype);
  service.store = {
    state,
    async update(mutator) { mutator(this.state); },
  };
  service.refreshAutoMix = () => {
    refreshCount++;
    return Promise.resolve(true);
  };

  await service.setLoop('track');

  assert.equal(state.loopMode, 'track');
  assert.equal(refreshCount, 1);
});

test('builds a beat-matched plan when the repeated track is both outgoing and incoming', () => {
  const track = { id: 'repeat-me', duration: 180 };
  const outgoing = {
    bpm: 120, confidence: 0.9,
    downbeats: Array.from({ length: 90 }, (_, index) => 0.5 + index * 2),
    camelot: 8, mode: 'major', keyConfidence: 0.8, vocalBandActivity: 0.2,
  };
  const incoming = {
    bpm: 120, confidence: 0.9,
    downbeats: [0.5, 8.5, 16.5],
    camelot: 8, mode: 'major', keyConfidence: 0.8, vocalBandActivity: 0.2,
  };

  const plan = planBeatMatchedTransition(track, track, outgoing, incoming);

  assert.ok(plan, 'same-track repeat should still produce a transition plan');
  assert.equal(plan.outgoingId, 'repeat-me');
  assert.equal(plan.incomingId, 'repeat-me');
});

test('creates a conservative same-track fallback crossfade when beat analysis cannot plan', () => {
  const plan = buildTrackRepeatFallbackPlan({ id: 'repeat-me', duration: 180 });

  assert.ok(plan);
  assert.equal(plan.fallback, 'same-track-repeat');
  assert.equal(plan.outgoingId, 'repeat-me');
  assert.equal(plan.incomingId, 'repeat-me');
  assert.equal(plan.fadeSeconds, 8);
  assert.equal(plan.mixStart, 172);
  assert.equal(plan.incomingCue, 0.5);
  assert.equal(plan.tempoRatio, 1);
});

test('does not force a repeat crossfade for tracks shorter than twenty seconds', () => {
  assert.equal(buildTrackRepeatFallbackPlan({ id: 'short', duration: 19 }), null);
});

test('schedules repeated-track crossfade immediately without waiting for beat analysis', async () => {
  const current = { id: 'repeat-now', title: 'Repeat Now', duration: 180 };
  let analysisCalls = 0;
  const service = Object.create(AudioService.prototype);
  service.store = {
    state: {
      current,
      queue: [],
      loopMode: 'track',
      currentStartedAt: Date.now() - 1000,
      currentPausedAt: null,
    },
  };
  service.autoMix = {
    available: true,
    async plan() {
      analysisCalls++;
      throw new Error('Track repeat should not wait for full beat analysis.');
    },
  };
  service.party = { current: null };
  service.player = { state: { status: AudioPlayerStatus.Playing } };
  service.autoMixTimer = null;
  service.autoMixPrefetchTimer = null;
  service.autoMixGeneration = 0;
  service.partyAutoMixRefreshTimer = null;
  service.partyAutoMixRefreshKey = null;
  service.speakingDirect = false;
  service.mixer = null;

  const scheduled = await service.refreshAutoMix();

  assert.equal(scheduled, true);
  assert.equal(analysisCalls, 0);
  assert.ok(service.autoMixTimer, 'a transition timer should be scheduled');
  service.clearAutoMixTimer();
});
