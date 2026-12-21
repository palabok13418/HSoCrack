import test from 'node:test';
import assert from 'node:assert/strict';
import { planBeatMatchedTransition } from '../src/services/automix.js';

function grid({ bpm = 120, confidence = 0.9, downbeats = [] } = {}) {
  return { bpm, confidence, downbeats };
}

const outgoing = { id: 'outgoing', duration: 180 };
const incoming = { id: 'incoming', duration: 210 };

test('plans a downbeat-aligned crossfade for tempo-compatible tracks', () => {
  const downbeats = Array.from({ length: 90 }, (_, index) => 0.5 + index * 2);
  const plan = planBeatMatchedTransition(
    outgoing,
    incoming,
    grid({ bpm: 120, downbeats }),
    grid({ bpm: 119, downbeats: [0.5, 8.5, 16.5] }),
  );
  assert.ok(plan);
  assert.equal(plan.outgoingId, 'outgoing');
  assert.equal(plan.incomingId, 'incoming');
  assert.equal(plan.mixStart, 164.5);
  assert.equal(plan.incomingCue, 0.5);
  assert.ok(plan.fadeSeconds >= 5 && plan.fadeSeconds <= 24);
});

test('declines pairs whose tempos would drift during the transition', () => {
  const downbeats = Array.from({ length: 90 }, (_, index) => 0.5 + index * 2);
  assert.equal(
    planBeatMatchedTransition(
      outgoing,
      incoming,
      grid({ bpm: 120, downbeats }),
      grid({ bpm: 112, downbeats: [0.5, 8.5] }),
    ),
    null,
  );
});

test('declines tempo differences above the 1.5% beat-lock window', () => {
  const downbeats = Array.from({ length: 90 }, (_, index) => 0.5 + index * 2);
  assert.equal(
    planBeatMatchedTransition(
      outgoing,
      incoming,
      grid({ bpm: 120, downbeats }),
      grid({ bpm: 118, downbeats: [0.5, 8.5] }),
    ),
    null,
  );
});

test('declines low-confidence or incomplete beat grids', () => {
  assert.equal(
    planBeatMatchedTransition(
      outgoing,
      incoming,
      grid({ confidence: 0.4, downbeats: [160, 162, 164] }),
      grid({ downbeats: [0.5, 8.5] }),
    ),
    null,
  );
  assert.equal(
    planBeatMatchedTransition(
      outgoing,
      incoming,
      grid({ downbeats: [160, 162, 164] }),
      grid({ downbeats: [] }),
    ),
    null,
  );
});

test('skips short tracks rather than forcing an unreliable overlap', () => {
  assert.equal(
    planBeatMatchedTransition(
      { id: 'short', duration: 34 },
      incoming,
      grid({ downbeats: [16, 18, 20] }),
      grid({ downbeats: [0.5, 8.5] }),
    ),
    null,
  );
});
