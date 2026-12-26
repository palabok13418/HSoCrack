import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  STOCKTON_PALETTES,
  STOCKTON_TIME_ZONE,
  generateStocktonPalette,
  getStocktonAppearanceAt,
  getStocktonMinuteOfDay,
  getStocktonSunTimes,
  getStocktonTimePhase,
  stocktonWeatherPaletteCategory,
} from '../assets/web/heatwave-palette.js';

test('uses Stockton local time and Pacific daylight-saving changes', () => {
  assert.equal(STOCKTON_TIME_ZONE, 'America/Los_Angeles');
  // 23:30 UTC is 15:30 in Stockton on this winter date.
  assert.equal(getStocktonMinuteOfDay(new Date('2026-12-23T23:30:00.000Z')), 15 * 60 + 30);

  const winter = getStocktonSunTimes(new Date('2026-12-21T20:00:00.000Z'));
  const summer = getStocktonSunTimes(new Date('2026-06-21T20:00:00.000Z'));
  assert.equal(winter.utcOffsetMinutes, -480);
  assert.equal(summer.utcOffsetMinutes, -420);
  assert.ok(summer.sunset - winter.sunset > 200, 'summer sunset should be substantially later than winter sunset');
  assert.ok(winter.sunrise > 6 * 60 && winter.sunrise < 8 * 60);
  assert.ok(summer.sunrise > 4 * 60 && summer.sunrise < 7 * 60);
});

test('selects solar phases using Stockton sunrise, solar noon and sunset', () => {
  const cases = [
    ['2026-12-23T08:00:00.000Z', 'night'],
    ['2026-12-23T14:00:00.000Z', 'pre-dawn'],
    ['2026-12-23T15:00:00.000Z', 'dawn'],
    ['2026-12-23T17:00:00.000Z', 'morning'],
    ['2026-12-23T20:00:00.000Z', 'midday'],
    ['2026-12-23T22:00:00.000Z', 'afternoon'],
    ['2026-12-24T00:00:00.000Z', 'golden-hour'],
    ['2026-12-24T01:30:00.000Z', 'blue-hour'],
    ['2026-12-24T03:30:00.000Z', 'night'],
  ];

  for (const [timestamp, expected] of cases) {
    assert.equal(getStocktonTimePhase(new Date(timestamp)), expected, timestamp);
  }
});

test('defines a distinct five-swatch reference palette for every solar phase', () => {
  assert.deepEqual(
    Object.keys(STOCKTON_PALETTES),
    ['night', 'pre-dawn', 'dawn', 'morning', 'midday', 'afternoon', 'golden-hour', 'blue-hour'],
  );
  for (const [name, colors] of Object.entries(STOCKTON_PALETTES)) {
    assert.equal(colors.length, 5, name);
    for (const color of colors) assert.match(color, /^#[0-9A-F]{6}$/i, name + ': ' + color);
    assert.equal(new Set(colors).size, 5, name + ' swatches should be distinct');
  }
});

test('generates different Stockton palettes for clear, cloud, fog, rain, snow and storm conditions', () => {
  const date = new Date('2026-12-23T20:00:00.000Z');
  const conditions = [
    ['clear', { weatherCode: 0, temperatureF: 72, cloudCoverPercent: 8, humidity: 38, precipitationMm: 0 }],
    ['cloudy', { weatherCode: 3, temperatureF: 58, cloudCoverPercent: 92, humidity: 65, precipitationMm: 0 }],
    ['fog', { weatherCode: 45, temperatureF: 49, cloudCoverPercent: 100, humidity: 96, precipitationMm: 0 }],
    ['rain', { weatherCode: 63, temperatureF: 54, cloudCoverPercent: 100, humidity: 88, precipitationMm: 3, rainMm: 3 }],
    ['snow', { weatherCode: 73, temperatureF: 31, cloudCoverPercent: 82, humidity: 78, snowfallCm: 0.4 }],
    ['storm', { weatherCode: 95, temperatureF: 61, cloudCoverPercent: 100, humidity: 92, precipitationMm: 7, showersMm: 4 }],
  ];
  const generated = new Map();
  for (const [expected, weather] of conditions) {
    assert.equal(stocktonWeatherPaletteCategory(weather), expected);
    const appearance = getStocktonAppearanceAt(date, weather);
    assert.equal(appearance.name, 'midday');
    assert.equal(appearance.weatherCategory, expected);
    assert.equal(appearance.colors.length, 5);
    generated.set(expected, appearance.colors.join('|'));
  }
  assert.equal(new Set(generated.values()).size, conditions.length);
});

test('tracks every palette-driving weather measurement when deciding to refresh', () => {
  const date = new Date('2026-12-23T20:00:00.000Z');
  const base = {
    weatherCode: 63,
    temperatureF: 54,
    cloudCoverPercent: 100,
    humidity: 88,
    precipitationMm: 1,
    rainMm: 1,
    showersMm: 0,
    snowfallCm: 0,
    windMph: 4,
  };
  const calm = getStocktonAppearanceAt(date, base);
  const windy = getStocktonAppearanceAt(date, { ...base, windMph: 28 });
  assert.notEqual(calm.key, windy.key);
  assert.notDeepEqual(calm.colors, windy.colors);

  const lighterRain = getStocktonAppearanceAt(date, { ...base, precipitationMm: 1 });
  const heavierRain = getStocktonAppearanceAt(date, { ...base, precipitationMm: 5, rainMm: 5 });
  assert.notEqual(lighterRain.key, heavierRain.key);
  assert.notDeepEqual(lighterRain.colors, heavierRain.colors);
});

test('uses a time-only reference palette when live weather is unavailable', () => {
  const date = new Date('2026-12-23T20:00:00.000Z');
  const generated = generateStocktonPalette(date, null);
  const appearance = getStocktonAppearanceAt(date, null);
  assert.deepEqual(generated, appearance.colors);
  assert.equal(appearance.weatherCategory, 'unknown');
  assert.equal(appearance.name, 'midday');
});

test('Heatwave and every ReactBits background share the same live Stockton palette', () => {
  const root = new URL('../', import.meta.url);
  const heatwave = fs.readFileSync(new URL('assets/web/heatwave.js', root), 'utf8');
  const manager = fs.readFileSync(new URL('src/web/backgrounds/manager.jsx', root), 'utf8');
  assert.match(heatwave, /getStocktonAppearanceAt\(new Date\(\), currentWeather\)/);
  assert.match(heatwave, /hso:stockton-weather/);
  assert.match(manager, /getStocktonAppearanceAt\(new Date\(\), currentWeather\)/);
  assert.match(manager, /hso:stockton-weather/);
  assert.ok(manager.includes("props = { colors, colorMode: 'flow'"));
  for (const prop of ['shardColor={colors[2]}', 'color={colors[3]}', 'horizonColor={colors[1]}', 'tint={colors[3]}']) {
    assert.ok(manager.includes(prop), prop);
  }
});
