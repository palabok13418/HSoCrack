const TIME_PERIODS = Object.freeze({
  morning: [
    'Good Morning, {name}.',
    'A bright morning to you, {name}.',
    'Morning, {name} — hope you are doing well.',
    'Wishing you a great start, {name}.',
    'Rise and shine, {name}.',
  ],
  afternoon: [
    'Good Afternoon, {name}.',
    'A pleasant afternoon to you, {name}.',
    'Hope your afternoon is going smoothly, {name}.',
    'Afternoon, {name} — take a moment to enjoy it.',
    'Wishing you a good rest of the day, {name}.',
  ],
  evening: [
    'Good Evening, {name}.',
    'A peaceful evening to you, {name}.',
    'Hope your evening is treating you well, {name}.',
    'Evening, {name} — settle in and make it a good one.',
    'Wishing you a relaxing evening, {name}.',
  ],
  late: [
    'Good Night, {name}.',
    'A quiet late night to you, {name}.',
    'Hope the night is going well, {name}.',
    'Checking in after hours, {name} — hope all is well.',
    'Wishing you a calm night, {name}.',
  ],
});

const WEATHER_LINES = Object.freeze({
  clear: [
    'Stockton is clear and sunny right now.',
    'The skies over Stockton are bright and clear.',
    'It is a lovely, sunlit stretch in Stockton today.',
    'Stockton is getting a clear sky and plenty of sunshine.',
    'Current conditions in Stockton are looking bright and open.',
  ],
  cloudy: [
    'Stockton has a mix of clouds and softer skies right now.',
    'Clouds are moving across Stockton, giving the sky a softer look.',
    'It is cloudy around Stockton at the moment.',
    'Stockton is seeing a mostly cloudy sky right now.',
    'The sky over Stockton is muted with cloud cover today.',
  ],
  rain: [
    'Rain or showers are moving through Stockton, so an umbrella may help.',
    'Stockton is seeing wet weather right now — take care if you head outside.',
    'There is some rain around Stockton at the moment.',
    'Showers are in the picture for Stockton; keep a jacket handy.',
    'It is a damp stretch in Stockton, so watch for slick roads.',
  ],
  snow: [
    'Stockton is seeing wintry precipitation, so take care on the roads.',
    'Wintry weather is showing up around Stockton right now.',
    'There may be snow or icy precipitation around Stockton; stay cautious outside.',
    'Stockton has wintry conditions at the moment — keep warm.',
    'A colder, wintry spell is showing up in Stockton today.',
  ],
  storm: [
    'Stormy weather is affecting Stockton; keep an eye on local conditions.',
    'Stockton is seeing thunderstorm conditions — stay weather-aware.',
    'There is unsettled storm activity around Stockton right now.',
    'Thunderstorms are in the forecast picture for Stockton; take care outside.',
    'Stockton has stormy skies at the moment, so keep safety in mind.',
  ],
});

export const DASHBOARD_GREETING_MESSAGES = Object.freeze(
  Object.entries(TIME_PERIODS).flatMap(([period, openers]) =>
    Object.entries(WEATHER_LINES).flatMap(([weather, lines]) =>
      openers.map((opener, variant) => Object.freeze({
        period,
        weather,
        variant,
        template: opener + ' ' + lines[variant],
      })),
    ),
  ),
);

function stocktonParts(date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  return Object.fromEntries(parts.map((part) => [part.type, part.value]));
}

export function stocktonTimePeriod(date = new Date()) {
  const hour = Number(stocktonParts(date).hour || 0);
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 22) return 'evening';
  return 'late';
}

export function stocktonWeatherCategory(weatherCode) {
  const code = Number(weatherCode);
  if (code === 0) return 'clear';
  if (code === 45 || code === 48) return 'cloudy';
  if (code >= 1 && code <= 3) return 'cloudy';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95 && code <= 99) return 'storm';
  return 'cloudy';
}

export function describeStocktonWeather(weatherCode) {
  const code = Number(weatherCode);
  const labels = new Map([
    [0, 'Clear'], [1, 'Mainly clear'], [2, 'Partly cloudy'], [3, 'Overcast'],
    [45, 'Fog'], [48, 'Depositing rime fog'],
    [51, 'Light drizzle'], [53, 'Drizzle'], [55, 'Dense drizzle'],
    [56, 'Freezing drizzle'], [57, 'Dense freezing drizzle'],
    [61, 'Light rain'], [63, 'Rain'], [65, 'Heavy rain'],
    [66, 'Freezing rain'], [67, 'Heavy freezing rain'],
    [71, 'Light snow'], [73, 'Snow'], [75, 'Heavy snow'], [77, 'Snow grains'],
    [80, 'Rain showers'], [81, 'Rain showers'], [82, 'Heavy rain showers'],
    [85, 'Snow showers'], [86, 'Heavy snow showers'],
    [95, 'Thunderstorm'], [96, 'Thunderstorm with hail'], [99, 'Thunderstorm with heavy hail'],
  ]);
  return labels.get(code) || 'Current conditions';
}

function randomIndex(length, random) {
  if (!length) return -1;
  const value = Number(random());
  if (!Number.isFinite(value)) return 0;
  return Math.min(length - 1, Math.max(0, Math.floor(value * length)));
}

export function buildDashboardGreeting(date = new Date(), weather = null, name = 'Member', random = Math.random) {
  const period = stocktonTimePeriod(date);
  const safeName = String(name || 'Member').trim().slice(0, 48) || 'Member';
  const hasWeather = weather && Number.isFinite(Number(weather.weatherCode));
  const category = hasWeather ? stocktonWeatherCategory(weather.weatherCode) : null;
  const candidates = hasWeather
    ? DASHBOARD_GREETING_MESSAGES.filter((entry) => entry.period === period && entry.weather === category)
    : TIME_PERIODS[period].map((opener) => ({ template: opener }));

  const selected = candidates[randomIndex(candidates.length, random)] || candidates[0];
  return selected.template.replace('{name}', safeName);
}

function decodeXmlText(value) {
  return String(value || '')
    .replace(/^\\s*<!\\[CDATA\\[/i, '')
    .replace(/\\]\\]>\\s*$/i, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\\d+|amp|lt|gt|quot|apos|nbsp);/gi, (entity, code) => {
      const key = String(code).toLowerCase();
      if (key === 'amp') return '&';
      if (key === 'lt') return '<';
      if (key === 'gt') return '>';
      if (key === 'quot') return '"';
      if (key === 'apos') return "'";
      if (key === 'nbsp') return ' ';
      if (key.startsWith('#x')) return String.fromCodePoint(Number.parseInt(key.slice(2), 16) || 32);
      if (key.startsWith('#')) return String.fromCodePoint(Number.parseInt(key.slice(1), 10) || 32);
      return ' ';
    })
    .replace(/\\s+/g, ' ')
    .trim();
}

function xmlTag(item, tagNames) {
  for (const tag of tagNames) {
    const escaped = tag.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\$&');
    const match = item.match(new RegExp('<' + escaped + '(?:\\s[^>]*)?>([\\s\\S]*?)<\\/' + escaped + '\\s*>', 'i'));
    if (match) return decodeXmlText(match[1]);
  }
  return '';
}

function safeLocalFeedUrl(value, kind) {
  try {
    const url = new URL(value);
    const permitted = kind === 'event'
      ? ['estockton.com', 'www.estockton.com']
      : ['stocktonia.org', 'www.stocktonia.org'];
    if (url.protocol !== 'https:' || !permitted.includes(url.hostname.toLowerCase())) return '';
    return url.toString();
  } catch {
    return '';
  }
}

const LOCAL_STORY_PATTERN = /\\b(stockton|san joaquin|delta college|university of the pacific|stockton unified|stocktonia)\\b/i;
const SENSITIVE_STORY_PATTERN = /\\b(shoot(?:ing|ings)?|homicide|murder(?:ed)?|killed|killings|death|deadly|fatal|died|assault|rape|sexual abuse|stabbing|gunfire|mass casualty)\\b/i;

export function parseStocktonFeed(xml, kind = 'news', now = new Date()) {
  const items = [...String(xml || '').matchAll(/<(item|entry)\\b[^>]*>([\\s\\S]*?)<\\/\\1\\s*>/gi)];
  const nowMs = new Date(now).getTime();
  const parsed = [];

  for (const match of items) {
    const entry = match[2];
    const title = xmlTag(entry, ['title']);
    if (!title) continue;
    const description = xmlTag(entry, ['description', 'content:encoded', 'summary', 'content']);
    const rawLink = xmlTag(entry, ['link', 'guid']) ||
      (entry.match(/<link\\b[^>]*href=["']([^"']+)["']/i)?.[1] || '');
    const url = safeLocalFeedUrl(rawLink, kind);
    if (!url) continue;

    let publishedAt = null;
    const dateText = xmlTag(entry, ['pubDate', 'published', 'updated', 'dc:date']);
    if (dateText) {
      const parsedDate = Date.parse(dateText);
      if (Number.isFinite(parsedDate)) publishedAt = new Date(parsedDate).toISOString();
    }

    if (kind === 'news') {
      if (!publishedAt || nowMs - new Date(publishedAt).getTime() > 72 * 60 * 60 * 1000 ||
          new Date(publishedAt).getTime() > nowMs + 5 * 60 * 1000) continue;
      const storyText = title + ' ' + description;
      if (!LOCAL_STORY_PATTERN.test(storyText) || SENSITIVE_STORY_PATTERN.test(storyText)) continue;
    }

    parsed.push(Object.freeze({
      title: title.slice(0, 115),
      description: description.slice(0, 220),
      url,
      publishedAt,
      kind,
    }));
    if (parsed.length >= 12) break;
  }

  return parsed;
}

export function selectStocktonLocalUpdate(updates = {}, random = Math.random) {
  const events = Array.isArray(updates.events) ? updates.events : [];
  const news = Array.isArray(updates.news) ? updates.news : [];
  let pool = [];
  if (events.length && news.length) {
    // Keep both community events and local reporting represented without
    // letting whichever feed has more entries dominate the selection.
    pool = random() < 0.5 ? events : news;
  } else {
    pool = events.length ? events : news;
  }
  if (!pool.length) return null;

  const selected = pool[randomIndex(pool.length, random)];
  if (!selected || !selected.title || !selected.url) return null;
  return Object.freeze({
    kind: selected.kind || (events.includes(selected) ? 'event' : 'news'),
    title: selected.title,
    url: selected.url,
    text: (selected.kind === 'event' ? 'Coming up in Stockton: ' : 'Around Stockton: ') + selected.title,
  });
}
