import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  buildDashboardGreeting,
  parseStocktonFeed,
  selectStocktonLocalUpdate,
  stocktonTimePeriod,
  stocktonWeatherCategory,
} from '../src/web/dashboard-greetings.js';
import { createWebServer, WebStore } from '../src/web/server.js';
import { sanitizeGreetingContinuation } from '../assets/web/greeting-ai.js';

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return 'http://127.0.0.1:' + server.address().port;
}

test('builds a clean time-of-day salutation without mixing in weather or headlines', () => {
  assert.equal(
    buildDashboardGreeting(new Date('2026-12-23T20:00:00.000Z'), 'Ryker Florendo'),
    'Good afternoon, Ryker Florendo.',
  );
  assert.equal(
    buildDashboardGreeting(new Date('2026-12-23T16:00:00.000Z'), 'Ryker Florendo'),
    'Good morning, Ryker Florendo.',
  );
  assert.equal(
    buildDashboardGreeting(new Date('2026-12-24T08:00:00.000Z'), 'Ryker Florendo'),
    'Good night, Ryker Florendo.',
  );
  assert.doesNotMatch(
    buildDashboardGreeting(new Date('2026-12-23T20:00:00.000Z'), 'Ryker Florendo'),
    /Stockton|weather|news|°F/i,
  );
});


test('accepts a short weather-aware continuation and rejects duplicated status-feed content', () => {
  assert.equal(
    sanitizeGreetingContinuation('Hope the overcast skies make today a little more peaceful.', 'Ryker Florendo'),
    'Hope the overcast skies make today a little more peaceful.',
  );
  assert.equal(
    sanitizeGreetingContinuation('Stockton has overcast skies and 40°F today.', 'Ryker Florendo'),
    '',
  );
  assert.equal(
    sanitizeGreetingContinuation('Around Stockton: local community news and upcoming events.', 'Ryker Florendo'),
    '',
  );
  assert.equal(
    sanitizeGreetingContinuation('Good morning, Ryker Florendo. Hope your day feels calm and easy.', 'Ryker Florendo'),
    '',
  );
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
  assert.equal(buildDashboardGreeting(new Date('2026-12-23T20:00:00.000Z'), 'Ryker Florendo'),
    'Good afternoon, Ryker Florendo.');
});

test('parses upcoming Stockton events and only fresh, local, non-sensitive news', () => {
  const now = new Date('2026-12-23T20:00:00.000Z');
  const eventsFeed = '<rss><channel><item>' +
    '<title><![CDATA[Stockton Community Market]]></title>' +
    '<link>https://www.estockton.com/Events/Details?eventId=42</link>' +
    '<description><![CDATA[Meet local makers this weekend.]]></description>' +
    '</item></channel></rss>';
  const newsFeed = '<rss><channel>' +
    '<item><title>Stockton library expands weekend hours</title>' +
    '<link>https://stocktonia.org/news/library-hours/</link>' +
    '<pubDate>' + now.toUTCString() + '</pubDate>' +
    '<description>More access for Stockton families.</description></item>' +
    '<item><title>Stockton shooting investigation continues</title>' +
    '<link>https://stocktonia.org/news/unwanted-story/</link>' +
    '<pubDate>' + now.toUTCString() + '</pubDate>' +
    '<description>Local public safety update.</description></item>' +
    '<item><title>Stockton plans older community project</title>' +
    '<link>https://stocktonia.org/news/old-story/</link>' +
    '<pubDate>Mon, 15 Dec 2025 10:00:00 GMT</pubDate>' +
    '<description>Older local report.</description></item></channel></rss>';

  const events = parseStocktonFeed(eventsFeed, 'event', now);
  const news = parseStocktonFeed(newsFeed, 'news', now);
  assert.equal(events.length, 1);
  assert.equal(events[0].title, 'Stockton Community Market');
  assert.equal(news.length, 1);
  assert.equal(news[0].title, 'Stockton library expands weekend hours');

  assert.equal(selectStocktonLocalUpdate({ events, news }, () => 0).kind, 'event');
  const localNews = selectStocktonLocalUpdate({ events, news }, () => 0.999999);
  assert.equal(localNews.kind, 'news');
  assert.match(localNews.text, /^Around Stockton:/);
  assert.equal(selectStocktonLocalUpdate({ events: [], news: [] }), null);
});

test('serves authenticated weather-aware greetings and caches Stockton weather and local updates', async (context) => {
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

  const feedDate = new Date().toUTCString();
  const eventsFeed = '<rss><channel><item>' +
    '<title>Stockton Library MakerSpace hours</title>' +
    '<link>https://www.estockton.com/Events/Details?eventId=9</link>' +
    '<description>Community calendar event.</description>' +
    '</item></channel></rss>';
  const newsFeed = '<rss><channel><item>' +
    '<title>Stockton community garden receives support</title>' +
    '<link>https://stocktonia.org/news/community-garden/</link>' +
    '<pubDate>' + feedDate + '</pubDate>' +
    '<description>More local community news.</description>' +
    '</item></channel></rss>';

  const calls = { weather: 0, events: 0, news: 0 };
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
        },
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (target === 'https://www.estockton.com/Events/rss/385') {
      calls.events += 1;
      return new Response(eventsFeed, { status: 200, headers: { 'content-type': 'application/rss+xml' } });
    }
    if (target === 'https://stocktonia.org/feed/') {
      calls.news += 1;
      return new Response(newsFeed, { status: 200, headers: { 'content-type': 'application/rss+xml' } });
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
  assert.deepEqual(calls, { weather: 0, events: 0, news: 0 });

  const headers = { Cookie: '__Host-hso_session=' + sessionToken };
  const first = await fetch(baseUrl + '/api/dashboard/greeting', { headers });
  assert.equal(first.status, 200);
  const payload = await first.json();
  assert.equal(payload.location, 'Stockton, CA');
  assert.equal(payload.source, 'Open-Meteo');
  assert.equal(payload.weather.temperatureF, 72.4);
  assert.equal(payload.weather.condition, 'Clear');
  assert.match(payload.message, /Ryker Florendo/);
  assert.doesNotMatch(payload.message, /Stockton|weather|news|°F|Around Stockton/i);
  assert.ok(['event', 'news'].includes(payload.localUpdate.kind));
  assert.match(payload.localUpdate.text, /^(Coming up in Stockton|Around Stockton):/);
  assert.match(payload.localUpdate.url, /^https:\/\/(www\.)?(estockton\.com|stocktonia\.org)\//);
  assert.deepEqual(calls, { weather: 1, events: 1, news: 1 });

  const second = await fetch(baseUrl + '/api/dashboard/greeting', { headers });
  assert.equal(second.status, 200);
  assert.deepEqual(calls, { weather: 1, events: 1, news: 1 });

  const script = await fetch(baseUrl + '/assets/web/greeting.js');
  assert.equal(script.status, 200);
  assert.match(script.headers.get('content-type'), /^text\/javascript/);
  const scriptContent = await script.text();
  assert.match(scriptContent, /api\/dashboard\/greeting/);
  assert.match(scriptContent, /dashboard-local-update/);
  assert.match(scriptContent, /noopener noreferrer/);
  assert.match(scriptContent, /greeting-ai\.js\?v=onnxruntime-1310-dev-20261224/);

  const localModelScript = await fetch(baseUrl + '/assets/web/greeting-ai.js');
  assert.equal(localModelScript.status, 200);
  assert.equal(localModelScript.headers.get('cache-control'), 'no-store');
  const localModelContent = await localModelScript.text();
  assert.match(localModelContent, /SmolLM2-135M-Instruct/);
  assert.match(localModelContent, /q4f16/);
  assert.match(localModelContent, /device: 'webgpu'/);
  assert.match(localModelContent, /onnxruntime-web@' \+ ONNX_RUNTIME_WEB_VERSION \+ '\/dist\//);
  assert.match(localModelContent, /wasmPaths = ONNX_RUNTIME_WASM_URL/);
  assert.match(localModelContent, /sanitizeGreetingContinuation/);
});
