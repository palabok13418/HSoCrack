const TIME_PERIODS = Object.freeze(['morning', 'afternoon', 'evening', 'late']);
const WEATHER_CATEGORIES = Object.freeze(['clear', 'cloudy', 'rain', 'snow', 'storm']);

function freezeGreetingTable(table) {
  return Object.freeze(Object.fromEntries(
    Object.entries(table).map(([period, categories]) => [
      period,
      Object.freeze(Object.fromEntries(
        Object.entries(categories).map(([category, variants]) => [category, Object.freeze(variants)])
      )),
    ])
  ));
}

const WEATHER_GREETING_VARIANTS = freezeGreetingTable({
  "morning": {
    "clear": [
      "Clear morning skies bring a peaceful start",
      "Morning sunshine gives the day a brighter beginning",
      "A fresh morning breeze makes everything feel lighter",
      "Golden morning light settles softly across the day",
      "Bright early sunshine adds warmth to the morning",
      "Calm blue skies make this morning feel open",
      "Morning sunlight gives familiar places a gentle glow",
      "The clear morning feels crisp and refreshing",
      "A gentle morning light makes the early hours inviting",
      "An open morning sky brings a cheerful feeling"
    ],
    "cloudy": [
      "Soft morning clouds give the day a quieter start",
      "Gray morning skies make the world feel peaceful",
      "Filtered morning light creates a gentle atmosphere",
      "A clouded morning brings a slower softer mood",
      "Low clouds make the morning feel especially calm",
      "The overcast morning leaves room for a cozy start",
      "Muted morning light gives everything a softer look",
      "Passing clouds add a little calm to the morning",
      "A quiet morning sky keeps the light comfortably soft",
      "Cloudy morning weather makes a relaxed start feel right"
    ],
    "rain": [
      "Light morning rain gives the streets a fresh shine",
      "Steady morning showers invite a slower start today",
      "Rain taps gently against the quiet morning",
      "Fresh rainfall makes the morning air feel renewed",
      "Morning drizzle brings a peaceful rhythm outside",
      "Soft rain turns the morning into a cozy scene",
      "Passing showers make the morning feel refreshed",
      "Rainy morning skies encourage a comfortable pace",
      "Cool morning rain settles softly over the neighborhood",
      "A little morning rain makes everything feel calm"
    ],
    "snow": [
      "Fresh morning snow gives the neighborhood a peaceful look",
      "Soft morning snowfall makes the early hours feel still",
      "A snowy morning brings a crisp quiet beauty",
      "Morning snow leaves rooftops looking wonderfully peaceful",
      "Fresh flakes brighten the calm morning air",
      "Winter light makes the snowy morning feel gentle",
      "Snow-covered streets give the morning a softer mood",
      "Falling snow makes the morning feel beautifully quiet",
      "A frosty morning sky sets a peaceful scene",
      "Snowfall adds a little wonder to the morning"
    ],
    "storm": [
      "Storm clouds make the morning feel slow and quiet",
      "Thunder in the distance calls for a cozy morning",
      "A stormy morning invites a slower indoor start",
      "Heavy morning skies bring a calm muted atmosphere",
      "Passing thunder makes a quiet morning feel dramatic",
      "Windy morning weather calls for a little extra comfort",
      "Dark clouds gather over an otherwise peaceful morning",
      "Rain and wind create a stormy morning mood",
      "Morning showers make a warm drink especially inviting",
      "A rumbling sky gives the morning a softer pace"
    ]
  },
  "afternoon": {
    "clear": [
      "A bright afternoon sky makes everything feel lighter",
      "Afternoon sunshine brings a warm cheerful glow",
      "Clear skies make the afternoon feel wonderfully open",
      "Golden sunlight gives the afternoon a relaxed warmth",
      "Bright afternoon light makes familiar places shine",
      "An open blue sky lifts the afternoon mood",
      "Sunlit afternoons make the day feel refreshed",
      "The clear afternoon brings a little extra brightness",
      "Warm sunshine makes this afternoon feel unhurried",
      "Blue skies give the afternoon a peaceful backdrop"
    ],
    "cloudy": [
      "A gentle afternoon sky sets a relaxed tone",
      "Soft afternoon clouds keep the daylight pleasantly muted",
      "Cloudy afternoon skies bring a quieter feeling",
      "Filtered sunlight gives the afternoon a mellow glow",
      "Gray afternoon clouds make a cozy pause appealing",
      "The overcast afternoon feels calm and unhurried",
      "Muted afternoon light creates a peaceful backdrop",
      "Passing clouds soften the feel of the afternoon",
      "A clouded afternoon brings an easygoing atmosphere",
      "Soft skies make the afternoon feel especially gentle"
    ],
    "rain": [
      "Steady afternoon showers invite a slower cozier pace",
      "Afternoon rain adds a calm rhythm to the day",
      "Passing showers give the afternoon a refreshing feel",
      "Rainy afternoon skies make a quiet break appealing",
      "Light rain softens the busy afternoon atmosphere",
      "Afternoon drizzle brings a welcome moment of calm",
      "Cool rain makes the afternoon feel freshly renewed",
      "Rain patters gently through the afternoon hours",
      "A rainy afternoon sets a peaceful indoor mood",
      "Soft showers give the afternoon a cozy backdrop"
    ],
    "snow": [
      "Afternoon snowfall turns familiar streets into a quiet scene",
      "Soft snow brightens the afternoon with winter calm",
      "A snowy afternoon makes the world feel still",
      "Falling flakes give the afternoon a gentle hush",
      "Fresh snow brings a crisp afternoon atmosphere",
      "The snowy afternoon looks peaceful and inviting",
      "Winter light softens the snowy afternoon sky",
      "Snow-covered rooftops make the afternoon feel serene",
      "An afternoon flurry adds charm to the day",
      "Cold air gives the afternoon a refreshing clarity"
    ],
    "storm": [
      "Heavy afternoon clouds make a cozy break feel welcome",
      "Afternoon thunder gives the sky a dramatic mood",
      "Stormy skies call for a slower afternoon pace",
      "Rain and wind make the afternoon feel quieter",
      "Dark clouds bring a dramatic afternoon atmosphere",
      "An approaching storm softens the afternoon light",
      "Afternoon showers make indoor comforts more inviting",
      "Strong winds add a restless afternoon rhythm",
      "A rumbling sky makes the afternoon feel unhurried",
      "Storm clouds create a moody afternoon backdrop"
    ]
  },
  "evening": {
    "clear": [
      "Soft evening sunshine leaves a warm golden glow",
      "Clear evening skies bring a peaceful close to day",
      "Golden evening light makes everything feel softer",
      "A calm evening sky creates a lovely backdrop",
      "Evening sunlight settles gently across the horizon",
      "Clear skies make the evening feel open and calm",
      "Warm dusk light gives the evening a gentle glow",
      "The evening sky glows with a quiet warmth",
      "Bright horizons make this evening feel especially peaceful",
      "A clear evening brings a welcome sense of calm"
    ],
    "cloudy": [
      "Clouded evening skies bring a calm muted feeling",
      "Soft evening clouds create a peaceful atmosphere",
      "Muted twilight gives the evening a gentle mood",
      "Gray evening skies make the world feel quieter",
      "An overcast evening invites a slower pace",
      "Clouds soften the colors of the evening sky",
      "Evening cloud cover keeps the atmosphere comfortably mellow",
      "A cloudy evening sky creates a calm backdrop",
      "Dim evening light gives everything a softer look",
      "Passing clouds make the evening feel unhurried"
    ],
    "rain": [
      "Evening rain adds a soothing rhythm to the quiet",
      "Soft showers make the evening feel especially cozy",
      "Rainy evening skies invite a slower pace",
      "Steady rain brings a peaceful evening atmosphere",
      "Light rainfall gives the evening a gentle hush",
      "Rain taps softly through the calm evening hours",
      "Evening drizzle makes warm comforts feel inviting",
      "Passing showers refresh the evening air",
      "A rainy evening creates a soothing backdrop",
      "Cool evening rain settles over the quiet streets"
    ],
    "snow": [
      "Snowy evening skies bring a soft winter calm",
      "Falling snow makes the evening feel beautifully still",
      "A quiet blanket of snow softens the evening",
      "Winter twilight gives the snowy evening a gentle glow",
      "Snowflakes drift through the peaceful evening air",
      "Fresh snow makes the evening feel especially serene",
      "Frosted rooftops create a lovely evening scene",
      "Soft evening snowfall brings a quiet end to today",
      "Cold evening air makes the snow sparkle gently",
      "The snowy evening feels calm and welcoming"
    ],
    "storm": [
      "Distant evening thunder gives the sky a dramatic mood",
      "Storm clouds make the evening feel wonderfully quiet",
      "Evening showers bring a slower cozier atmosphere",
      "Dark clouds settle over the evening horizon",
      "Rolling thunder adds a dramatic evening rhythm",
      "Windy skies make a quiet evening feel cozy",
      "A passing storm gives the evening a moody backdrop",
      "Heavy evening rain softens the sounds outside",
      "Stormy evening skies call for a comfortable indoor pause",
      "Rain and thunder make the evening feel still"
    ]
  },
  "late": {
    "clear": [
      "A clear night sky makes the stars feel closer",
      "Bright stars give the late night a peaceful glow",
      "Moonlight makes the quiet night feel gentle",
      "Clear night skies leave the stars shining overhead",
      "A calm night sky creates a peaceful backdrop",
      "Cool nighttime air feels crisp and refreshing",
      "Moonlit skies make the night feel softer",
      "The stars bring a little wonder to tonight",
      "A quiet clear night invites a restful pause",
      "Nighttime calm settles beneath the open sky"
    ],
    "cloudy": [
      "A cloudy night keeps the world feeling peaceful",
      "Soft nighttime clouds give the sky a muted look",
      "Overcast night skies make the late hours feel calm",
      "Clouds soften the quiet atmosphere of the night",
      "A clouded night brings a gentle restful mood",
      "Muted night skies create a peaceful backdrop",
      "Low clouds make the nighttime feel especially still",
      "Cloudy skies add a little softness to tonight",
      "The overcast night feels quiet and unhurried",
      "Soft clouds drift through the late night sky"
    ],
    "rain": [
      "Soft nighttime rain makes the late hours feel peaceful",
      "Steady rain brings a soothing nighttime rhythm",
      "Rain outside gives the late night a cozy feel",
      "Quiet night showers settle over the sleeping streets",
      "Nighttime drizzle makes the world feel calm",
      "A rainy night invites a slower restful pause",
      "Cool rain adds a gentle hush to tonight",
      "Raindrops create a peaceful nighttime rhythm",
      "Late night showers make staying cozy appealing",
      "Soft rain settles over the quiet nighttime streets"
    ],
    "snow": [
      "A quiet snowfall softens the nighttime streets",
      "Moonlight gives the snowy night a gentle glow",
      "Fresh night snow makes the late hours feel peaceful",
      "Snowflakes drift quietly through the night air",
      "A frosty night creates a calm winter scene",
      "Winter night skies look peaceful beneath falling snow",
      "Snow-covered rooftops make tonight feel especially still",
      "Soft snowfall gives the night a quiet charm",
      "Cold nighttime air makes fresh snow sparkle",
      "A snowy night settles into peaceful silence"
    ],
    "storm": [
      "A stormy night makes staying cozy feel especially nice",
      "Thunder rolls softly through the quiet night",
      "Heavy night clouds bring a dramatic atmosphere",
      "Rain and thunder give tonight a restless rhythm",
      "Stormy night skies make the late hours feel hushed",
      "A passing storm makes the night feel quieter",
      "Strong nighttime winds call for extra comfort",
      "Dark storm clouds settle over the quiet night",
      "Steady rain makes the night feel cozy indoors",
      "Lightning briefly brightens the distant nighttime sky"
    ]
  }
});
const UNKNOWN_WEATHER_VARIANTS = Object.freeze(Object.fromEntries(
  Object.entries({
  "morning": [
    "Morning light brings a calm start to the day",
    "A gentle start makes the morning feel promising",
    "The early morning hours offer a chance to reset",
    "A little calm gives the morning room to breathe",
    "The morning begins with space for something good",
    "A fresh morning leaves room for new possibilities",
    "The quiet morning invites an easygoing start",
    "There is time to find a comfortable morning rhythm",
    "A peaceful morning makes a lovely beginning",
    "Morning hours bring a chance to slow down"
  ],
  "afternoon": [
    "The afternoon offers room for a fresh start",
    "A calm afternoon makes space for good things",
    "There is still time to enjoy the afternoon",
    "The afternoon can unfold at a comfortable pace",
    "Afternoon breathing room makes the day feel lighter",
    "The afternoon ahead holds room for something good",
    "A relaxed afternoon brings a welcome pause",
    "The afternoon still has space for pleasant moments",
    "A steady afternoon makes everything feel manageable",
    "The afternoon invites a moment to reset"
  ],
  "evening": [
    "A peaceful evening brings a welcome change of pace",
    "The evening leaves room for a quieter moment",
    "A little calm makes the evening feel lighter",
    "The evening settles into a gentler rhythm",
    "An easy evening creates space to recharge",
    "The evening brings time to slow down",
    "A quiet moment can make the evening brighter",
    "The evening ahead invites a comfortable pause",
    "A softer evening makes room for rest",
    "The evening winds down at its own pace"
  ],
  "late": [
    "The quiet night invites a little time to unwind",
    "A peaceful night makes room for rest",
    "The late night hours move at an easy pace",
    "A calm night brings a welcome pause",
    "Nighttime offers space to let the day settle",
    "The world grows quieter as the night unfolds",
    "A gentle night makes slowing down feel natural",
    "The late night invites a restful moment",
    "A little quiet goes a long way tonight",
    "The night settles into a softer rhythm"
  ]
}).map(([period, variants]) => [
    period,
    Object.freeze(variants),
  ])
));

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
  const variants = category === 'unknown'
    ? UNKNOWN_WEATHER_VARIANTS[period]
    : WEATHER_GREETING_VARIANTS[period][category];
  const selected = variants[randomIndex(variants.length, random)];
  return selected + ' ' + safeName + '.';
}
