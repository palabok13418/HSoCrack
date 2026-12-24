import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  DASHBOARD_GREETING_MESSAGES,
  buildDashboardGreeting,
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

test('builds exactly 100 unique Stockton time-and-weather greetings', () => {
  assert.equal(DASHBOARD_GREETING_MESSAGES.length, 100);
  assert.equal(new Set(DASHBOARD_GREETING_MESSAGES.map((entry) => entry.template)).size, 100);
  assert.deepEqual(new Set(DASHBOARD_GREETING_MESSAGES.map((entry) => entry.period)),
    new Set(['morning', 'afternoon', 'evening', 'late']));
  assert.deepEqual(new Set(DASHBOARD_GREETING_MESSAGES.map((entry) => entry.weather)),
    new Set(['clear', 'cloudy', 'rain', 'snow', 'storm']));
});

test('uses Stockton local time and weather categories for the greeting', () => {
  assert.equal(stocktonTimePeriod(new Date('2026-12-23T16:00:00.000Z')), 'morning');
  assert.equal(stocktonTimePeriod(new Date('2026-12-23T20:00:00.000Z')), 'afternoon');
  assert.equal(stocktonTimePeriod(new Date('2026-12-24T02:00:00.000Z')), 'evening');
  assert.equal(stocktonTimePeriod(new Date('2026-12-24T08:00:00.000Z')), 'late');
  assert.equal(stocktonWeatherCategory(0), 'clear');
  assert.equal(stocktonWeatherCategory(45), 'cloudy');
  assert.equal(stocktonWeatherCategory(61), 'rain');
  assert.equal(stocktonWeatherCategory(73), 'snow');
  assert.equal(stocktonWeatherCategory(95), 'storm');
  assert.match(buildDashboardGreeting(new Date('2026-12-23T20:00:00.000Z'), {
    weatherCode: 0,
  }, 'Ryker Florendo'), /Good Afternoon, Ryker Florendo|afternoon.*Ryker Florendo/i);
  assert.match(buildDashboardGreeting(new Date('2026-12-23T20:00:00.000Z'), null, 'Ryker Florendo'),
    /Ryker Florendo/);
});

test('serves authenticated weather-aware greetings and caches Stockton weather', async (context) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-greeting-'));
  const store = new WebStore(path.join(directory, 'webapp.json'));
  const user = {
    discordId: '78901234567890123',
    username: 'ryker',
    globalName: 'Ryker Florendo',
  };
  const sessionToken = 'dashboard-greeting-test-session';
  store.saveUser(user);
  store.createSession(sessionToken, user.discordId);

  let weatherCalls = 0;
  const fetchImpl = async (url) => {
    assert.match(String(url), /^https:\/\/api\.open-meteo\.com\/v1\/forecast\?/);
    weatherCalls += 1;
    return new Response(JSON.stringify({
      current: {
        temperature_2m: 72.4,
        apparent_temperature: 71.1,
        relative_humidity_2m: 38,
        weather_code: 0,
        wind_speed_10m: 4.5,
      },
    }), { status: 200, headers: { 'content-type': 'application/json' } });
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
  assert.equal(weatherCalls, 0);

  const headers = { Cookie: '__Host-hso_session=' + sessionToken };
  const first = await fetch(baseUrl + '/api/dashboard/greeting', { headers });
  assert.equal(first.status, 200);
  const payload = await first.json();
  assert.equal(payload.location, 'Stockton, CA');
  assert.equal(payload.source, 'Open-Meteo');
  assert.equal(payload.weather.temperatureF, 72.4);
  assert.equal(payload.weather.condition, 'Clear');
  assert.match(payload.message, /Ryker Florendo/);
  assert.match(payload.message, /Stockton/);
  assert.equal(weatherCalls, 1);

  const second = await fetch(baseUrl + '/api/dashboard/greeting', { headers });
  assert.equal(second.status, 200);
  assert.equal(weatherCalls, 1);

  const script = await fetch(baseUrl + '/assets/web/greeting.js');
  assert.equal(script.status, 200);
  assert.match(script.headers.get('content-type'), /^text\/javascript/);
  assert.match(await script.text(), /api\/dashboard\/greeting/);
});
