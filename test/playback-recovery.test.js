import test from 'node:test';
import assert from 'node:assert/strict';
import { getRecoveryPositionMs } from '../src/services/state-store.js';

test('restores the latest checkpoint without counting time while the bot was offline', () => {
  assert.equal(getRecoveryPositionMs({
    currentPositionMs: 84250, currentStartedAt: 1000000, currentPausedAt: null,
  }, 2000000), 84250);
});

test('recovers older paused state from its pause timestamp', () => {
  assert.equal(getRecoveryPositionMs({
    currentPositionMs: null, currentStartedAt: 1000000, currentPausedAt: 1087500,
  }, 2000000), 87500);
});

test('recovers older playing state from the last start timestamp', () => {
  assert.equal(getRecoveryPositionMs({
    currentPositionMs: null, currentStartedAt: 1000000, currentPausedAt: null,
  }, 1092500), 92500);
});

test('returns zero when a valid playback clock is unavailable', () => {
  assert.equal(getRecoveryPositionMs({ currentPositionMs: null }, 1500), 0);
});
