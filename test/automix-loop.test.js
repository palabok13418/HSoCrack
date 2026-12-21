import test from 'node:test';
import assert from 'node:assert/strict';
import { isAutoMixIncomingValid } from '../src/services/audio-player.js';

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
