import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  buildDashboardGreeting,
  DASHBOARD_GREETING_VARIANT_COUNT,
  describeStocktonWeather,
  stocktonTimePeriod,
  stocktonWeatherCategory,
} from '../src/web/dashboard-greetings.js';
import { createWebServer, WebStore } from '../src/web/server.js';

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return 'http://127.0.0.1:' + server.address().port;
}

test('uses Stockton local time and all five weather categories', () => {
  assert.equal(stocktonTimePeriod(new Date('2026-12-23T16:00:00.000Z')), 'morning');
  assert.equal(stocktonTimePeriod(new Date('2026-12-23T20:00:00.000Z')), 'afternoon');
  assert.equal(stocktonTimePeriod(new Date('2026-12-24T02:00:00.000Z')), 'evening');
  assert.equal(stocktonTimePeriod(new Date('2026-12-24T08:00:00.000Z')), 'late');
  assert.equal(stocktonWeatherCategory(0), 'clear');
  assert.equal(stocktonWeatherCategory(45), 'cloudy');
  assert.equal(stocktonWeatherCategory(61), 'rain');
  assert.equal(stocktonWeatherCategory(73), 'snow');
  assert.equal(stocktonWeatherCategory(95), 'storm');
  assert.equal(stocktonWeatherCategory(null), 'unknown');
  assert.equal(describeStocktonWeather(0), 'Clear');
  assert.equal(describeStocktonWeather(61), 'Light rain');
});

test('provides exactly 200 unique time-and-weather greetings with the name at the end', () => {
  assert.equal(DASHBOARD_GREETING_VARIANT_COUNT, 200);
  const timeCases = [
    ['2026-12-23T16:00:00.000Z', 'morning'],
    ['2026-12-23T20:00:00.000Z', 'afternoon'],
    ['2026-12-24T02:00:00.000Z', 'evening'],
    ['2026-12-24T08:00:00.000Z', 'night'],
  ];
  const weatherCases = [0, 3, 61, 73, 95];
  const greetings = new Set();
  for (const [timestamp, periodWord] of timeCases) {
    for (const weatherCode of weatherCases) {
      for (let variant = 0; variant < 10; variant += 1) {
        const greeting = buildDashboardGreeting(
          new Date(timestamp),
          'Ryker Florendo',
          { weatherCode },
          () => (variant + 0.1) / 10,
        );
        const words = greeting.trim().split(/\s+/);
        assert.ok(words.length >= 5 && words.length <= 10, greeting);
        assert.ok(greeting.endsWith('Ryker.'), greeting);
        assert.ok(!/^Good (morning|afternoon|evening|night),/i.test(greeting), greeting);
        assert.ok(!/Stockton|news|headline|event|degrees|°F/i.test(greeting), greeting);
        greetings.add(greeting);
      }
    }
  }
  assert.equal(greetings.size, 200);
});

test('uses a neutral time-aware five-to-ten-word fallback when live weather is unavailable', () => {
  for (const [timestamp, periodWord] of [
    ['2026-12-23T16:00:00.000Z', 'morning'],
    ['2026-12-23T20:00:00.000Z', 'afternoon'],
    ['2026-12-24T02:00:00.000Z', 'evening'],
    ['2026-12-24T08:00:00.000Z', 'night'],
  ]) {
    const greeting = buildDashboardGreeting(new Date(timestamp), 'Jordan Member', null, () => 0.5);
    const count = greeting.trim().split(/\s+/).length;
    assert.ok(count >= 5 && count <= 10, greeting);
    assert.ok(greeting.endsWith('Jordan.'), greeting);
    assert.doesNotMatch(greeting, /^Good (morning|afternoon|evening|night),/i);
    assert.doesNotMatch(greeting, /sunshine|rain|snow|storm|cloud/i);
  }
});

test('serves one weather-aware greeting and no Stockton news or local model', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-greeting-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const user = { discordId: '78901234567890123', username: 'ryker', globalName: 'Ryker Florendo' };
  const sessionToken = 'dashboard-greeting-test-session';
  store.saveUser(user);
  store.createSession(sessionToken, user.discordId);

  const calls = { weather: 0 };
  const fetchImpl = async (url) => {
    const target = String(url);
    if (target.startsWith('https://api.open-meteo.com/v1/forecast?')) {
      calls.weather += 1;
      return new Response(JSON.stringify({
        current: {
          temperature_2m: 72.4,
          apparent_temperature: 71.1,
          relative_humidity_2m: 38,
          weather_code: 0,
          wind_speed_10m: 4.5,
          cloud_cover: 15,
          precipitation: 0,
          rain: 0,
          showers: 0,
          snowfall: 0,
          is_day: 1,
        },
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    throw new Error('Unexpected greeting fetch: ' + target);
  };
  const server = createWebServer({
    env: { WEB_APPROVED_GREETING_NAMES: '{"ryker":"Ryker Florendo"}' },
    store,
    fetchImpl,
    logger: { warn() {} },
  });
  const baseUrl = await listen(server);
  context.after(() => {
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const unauthorized = await fetch(baseUrl + '/api/dashboard/greeting');
  assert.equal(unauthorized.status, 401);
  assert.deepEqual(calls, { weather: 0 });
  const headers = { Cookie: '__Host-hso_session=' + sessionToken };
  const first = await fetch(baseUrl + '/api/dashboard/greeting', { headers });
  assert.equal(first.status, 200);
  const payload = await first.json();
  assert.equal(payload.weather.temperatureF, 72.4);
  assert.equal(payload.weather.condition, 'Clear');
  assert.equal(payload.weather.cloudCoverPercent, 15);
  assert.equal(payload.weather.isDay, true);
  assert.ok(payload.message.endsWith('Ryker.'), payload.message);
  assert.doesNotMatch(payload.message, /^Good (morning|afternoon|evening|night),/i);
  assert.doesNotMatch(payload.message, /Stockton|news|headline|event|°F/i);
  assert.equal(Object.prototype.hasOwnProperty.call(payload, 'localUpdate'), false);
  assert.deepEqual(calls, { weather: 1 });

  const second = await fetch(baseUrl + '/api/dashboard/greeting', { headers });
  assert.equal(second.status, 200);
  assert.deepEqual(calls, { weather: 1 });
  const script = await fetch(baseUrl + '/assets/web/greeting.js');
  assert.equal(script.status, 200);
  assert.match(script.headers.get('content-type'), /^text\/javascript/);
  const scriptContent = await script.text();
  assert.match(scriptContent, /api\/dashboard\/greeting/);
  assert.doesNotMatch(scriptContent, /greeting-ai|dashboard-weather|dashboard-local-update|localUpdate|SmolLM/i);
  const retiredModel = await fetch(baseUrl + '/assets/web/greeting-ai.js');
  assert.equal(retiredModel.status, 404);
});
