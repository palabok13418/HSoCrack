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
    'Good Evening, {name}.',
    'A quiet late evening to you, {name}.',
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
  fog: [
    'Stockton has low visibility from fog right now, so take it easy on the roads.',
    'Fog is hanging around Stockton; allow a little extra time if you head out.',
    'Stockton is seeing foggy conditions at the moment.',
    'A layer of fog is affecting visibility around Stockton right now.',
    'The air around Stockton is foggy, so keep visibility in mind outside.',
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
  if (code === 45 || code === 48) return 'fog';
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

function dailyVariant(date, hour) {
  const parts = stocktonParts(date);
  const day = Math.floor(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)) / 86_400_000);
  return Math.abs(day + hour) % 5;
}

export function buildDashboardGreeting(date = new Date(), weather = null, name = 'Member') {
  const period = stocktonTimePeriod(date);
  const safeName = String(name || 'Member').trim().slice(0, 48) || 'Member';
  const parts = stocktonParts(date);
  const hour = Number(parts.hour || 0);
  if (weather && Number.isFinite(Number(weather.weatherCode))) {
    const category = stocktonWeatherCategory(weather.weatherCode);
    const variant = dailyVariant(date, hour);
    const opener = TIME_PERIODS[period][variant].replace('{name}', safeName);
    return opener + ' ' + WEATHER_LINES[category][variant];
  }
  const fallback = TIME_PERIODS[period][dailyVariant(date, hour)];
  return fallback.replace('{name}', safeName);
}
