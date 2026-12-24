const TIME_PERIOD_LABELS = Object.freeze({
  morning: 'Good morning',
  afternoon: 'Good afternoon',
  evening: 'Good evening',
  late: 'Good night',
});
const TIME_PERIODS = Object.freeze(['morning', 'afternoon', 'evening', 'late']);
const WEATHER_CATEGORIES = Object.freeze(['clear', 'cloudy', 'rain', 'snow', 'storm']);

const WEATHER_GREETING_VARIANTS = Object.freeze({
  clear: Object.freeze([
    'Clear skies bring a bright, peaceful mood.',
    'Sunshine adds a little warmth to everything.',
    'The bright sky feels wonderfully refreshing.',
    'A sunny outlook makes things feel lighter.',
    'Enjoy the calm beneath those clear skies.',
    'Bright conditions bring a cheerful atmosphere.',
    'The sunshine gives everything a gentle glow.',
    'Blue skies make the world feel open.',
    'A clear sky creates a lovely backdrop.',
    'Let the sunshine brighten your surroundings.',
  ]),
  cloudy: Object.freeze([
    'Soft clouds create a calm, gentle atmosphere.',
    'Overcast skies bring a quieter feeling.',
    'Cloudy conditions keep the light pleasantly soft.',
    'A gentle sky sets a relaxed tone.',
    'The clouds give everything a softer feel.',
    'Gray skies make cozy moments especially inviting.',
    'A clouded sky feels wonderfully mellow.',
    'Filtered sunlight adds a peaceful touch.',
    'The softer light makes a lovely backdrop.',
    'Clouds overhead bring a peaceful atmosphere.',
  ]),
  rain: Object.freeze([
    'Light rain invites a slower, softer pace.',
    'Steady showers make cozy moments more appealing.',
    'Rainy skies bring a peaceful rhythm.',
    'A little rainfall softens the atmosphere.',
    'Let gentle showers set a calm mood.',
    'Wet weather makes warm comforts appealing.',
    'The rain adds a soothing background rhythm.',
    'Drizzly skies invite a little extra comfort.',
    'Rain outside makes indoor moments feel cozy.',
    'A passing shower can feel refreshing.',
  ]),
  snow: Object.freeze([
    'Soft snowfall makes everything feel peaceful.',
    'Cool snowflakes bring a quiet, gentle mood.',
    'Winter weather creates a calm atmosphere.',
    'A snowy sky makes everything feel still.',
    'Fresh snowfall sets a lovely scene.',
    'Cold air brings a crisp, refreshing feeling.',
    'Snowy weather invites extra cozy moments.',
    'Winter calm gives everything a softer feel.',
    'A frosty sky creates a peaceful backdrop.',
    'Falling snow makes the world feel quiet.',
  ]),
  storm: Object.freeze([
    'Stormy weather calls for a slower pace.',
    'Thunder outside makes indoors feel extra cozy.',
    'Heavy skies invite a little extra care.',
    'Rain and thunder create a dramatic backdrop.',
    'Unsettled weather makes comfort especially welcome.',
    'A passing storm deserves a little patience.',
    'Stay comfortable while the weather moves through.',
    'Storm clouds bring a quieter atmosphere.',
    'Strong winds make a cozy pause appealing.',
    'Take care while the skies settle down.',
  ]),
});
const UNKNOWN_WEATHER_VARIANTS = Object.freeze([
  'Wishing you a calm, comfortable day ahead.',
  'Hope the hours ahead feel peaceful.',
  'May the day bring a little ease.',
  'Wishing you a smooth and pleasant day.',
  'Hope you find a comfortable rhythm today.',
  'May your next few hours feel lighter.',
  'Wishing you a relaxed and steady day.',
  'Hope something good brightens your day.',
  'May today bring a welcome calm.',
  'Wishing you an easy, gentle pace.',
]);

export const DASHBOARD_GREETING_VARIANT_COUNT =
  TIME_PERIODS.length * WEATHER_CATEGORIES.length * 10;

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
  if (weatherCode === null || weatherCode === undefined || weatherCode === '') return 'unknown';
  const code = Number(weatherCode);
  if (!Number.isFinite(code)) return 'unknown';
  if (code === 0) return 'clear';
  if ((code >= 1 && code <= 3) || code === 45 || code === 48) return 'cloudy';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95 && code <= 99) return 'storm';
  return 'unknown';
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

export function buildDashboardGreeting(date = new Date(), name = 'Member', weather = null, random = Math.random) {
  const period = stocktonTimePeriod(date);
  const safeName = String(name || 'Member')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim()
    .split(/\s+/)[0]
    .slice(0, 48) || 'Member';
  const category = stocktonWeatherCategory(weather?.weatherCode);
  const variants = WEATHER_GREETING_VARIANTS[category] || UNKNOWN_WEATHER_VARIANTS;
  const selected = variants[randomIndex(variants.length, random)];
  return TIME_PERIOD_LABELS[period] + ', ' + safeName + '. ' + selected;
}
