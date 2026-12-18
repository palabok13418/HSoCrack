import test from 'node:test';
import assert from 'node:assert/strict';
import { nextMidnightTimestamp } from '../src/services/idle-cleanup.js';

test('computes the next Pacific midnight rather than adding a fixed 24 hours', () => {
  const now = Date.parse('2026-12-18T03:00:00.000Z'); // 7 PM on December 17 in Los Angeles.
  const midnight = nextMidnightTimestamp('America/Los_Angeles', now);
  assert.equal(new Date(midnight).toISOString(), '2026-12-18T08:00:00.000Z');
});

test('uses the following local calendar day across the daylight-saving transition', () => {
  const now = Date.parse('2027-03-14T07:30:00.000Z'); // Just before the spring-forward transition in Los Angeles.
  const midnight = nextMidnightTimestamp('America/Los_Angeles', now);
  assert.equal(new Date(midnight).toISOString(), '2027-03-14T08:00:00.000Z');
});
