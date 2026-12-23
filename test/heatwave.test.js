import test from 'node:test';
import assert from 'node:assert/strict';

import {
  STOCKTON_PALETTES,
  STOCKTON_TIME_ZONE,
  getStocktonAppearanceAt,
  getStocktonMinuteOfDay,
} from '../assets/web/heatwave.js';

test('uses Stockton local time for the background clock', () => {
  assert.equal(STOCKTON_TIME_ZONE, 'America/Los_Angeles');
  // 23:30 UTC is 15:30 in Stockton on this winter date.
  assert.equal(getStocktonMinuteOfDay(new Date('2026-12-23T23:30:00.000Z')), 15 * 60 + 30);
});

test('selects the six supplied Stockton palettes at their start times', () => {
  const cases = [
    [0, 'midnight'],
    [6 * 60 + 59, 'midnight'],
    [7 * 60, 'morning'],
    [11 * 60 + 29, 'morning'],
    [11 * 60 + 30, 'midday'],
    [14 * 60 + 29, 'midday'],
    [14 * 60 + 30, 'afternoon'],
    [16 * 60 + 44, 'afternoon'],
    [16 * 60 + 45, 'sunset'],
    [19 * 60 + 29, 'sunset'],
    [19 * 60 + 30, 'night'],
    [23 * 60 + 59, 'night'],
  ];

  for (const [minute, expected] of cases) {
    assert.equal(getStocktonAppearanceAt(minute).name, expected, String(minute));
  }
});

test('keeps the five supplied swatches in their original inner-to-outer order', () => {
  for (const [name, colors] of Object.entries(STOCKTON_PALETTES)) {
    const appearance = getStocktonAppearanceAt({
      midnight: 0,
      morning: 7 * 60,
      midday: 11 * 60 + 30,
      afternoon: 14 * 60 + 30,
      sunset: 16 * 60 + 45,
      night: 19 * 60 + 30,
    }[name]);
    assert.deepEqual(appearance.colors, colors);
    assert.equal(appearance.colors.length, 5);
  }
});

test('applies the supplied atmospheric adjustments to each time palette', () => {
  const morning = getStocktonAppearanceAt(7 * 60).settings;
  assert.equal(morning.haze, 0.5);
  assert.equal(morning.sharpness, 0.85);

  const sunset = getStocktonAppearanceAt(16 * 60 + 45).settings;
  assert.equal(sunset.heat, 1.3);

  for (const minute of [0, 20 * 60]) {
    const night = getStocktonAppearanceAt(minute).settings;
    assert.equal(night.speed, 0.7);
    assert.equal(night.grain, 0.25);
  }

  const noon = getStocktonAppearanceAt(12 * 60).settings;
  assert.equal(noon.speed, 1.5);
  assert.equal(noon.grain, 0.39);
  assert.equal(noon.fill, 0.29);
});
