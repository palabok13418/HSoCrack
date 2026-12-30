const TIME_PERIODS = Object.freeze(['morning', 'afternoon', 'evening', 'late']);
const WEATHER_CATEGORIES = Object.freeze(['clear', 'cloudy', 'rain', 'snow', 'storm']);

const WEATHER_GREETING_VARIANTS = Object.freeze({
  "morning": {
    "clear": [
      "The first sunlight makes this morning feel new",
      "Blue skies brought a little luck this morning",
      "The Delta looks generous in the morning light",
      "Sunlit windows make an early start worthwhile",
      "Morning brightness suits your side of town",
      "Clear air gives the morning rooftops clean edges",
      "A calm sunrise leaves room for good things",
      "Even the levee paths look inviting at daybreak",
      "The valley woke up wearing its brightest blue",
      "Daybreak has lifted the whole neighborhood already"
    ],
    "cloudy": [
      "Clouds are keeping this morning beautifully quiet",
      "Soft gray light makes waking up gentler today",
      "That silver sky gives familiar morning streets new character",
      "Low clouds tucked the hills away before breakfast",
      "Morning feels unhurried beneath this soft ceiling",
      "Muted daylight is taking the edge off everything",
      "The neighborhood looks lovely under pearl-gray morning skies",
      "Clouds turned sunrise into something quieter today",
      "Today arrived wrapped in a thoughtful morning shade",
      "There is comfort in this clouded morning"
    ],
    "rain": [
      "Rain is giving the morning sidewalks their own sparkle",
      "Your morning comes with a softer rainy soundtrack",
      "Fresh showers polished the streets overnight",
      "Raindrops are keeping the morning rooftops company",
      "The pavement is catching scraps of sunrise",
      "Take the slow lane; morning streets are shining",
      "That drizzle makes morning coffee sound even better",
      "The valley smells freshly washed this morning",
      "Little puddles are holding pieces of dawn",
      "Rain gave the early commute a glow"
    ],
    "snow": [
      "A rare dusting makes this morning feel cinematic",
      "Frost left the lawns wearing silver at sunrise",
      "Those pale flakes make morning rooftops look softer",
      "Cold morning light is sparkling along the fences",
      "Winter found a quiet way into the valley",
      "Your morning arrives with a little winter magic",
      "Flurries sketch slow patterns past the breakfast windows",
      "The sidewalks borrowed a touch of white overnight",
      "Frosty branches are catching the earliest light",
      "Snowfall hushed the neighborhood for a moment"
    ],
    "storm": [
      "Those thunderclouds are making quite an entrance",
      "Morning thunder gave the valley a pulse",
      "Stay cozy; morning skies are putting on a show",
      "Dark clouds are gathering beyond the levees",
      "That restless wind has everyone looking skyward",
      "Rain bands are rolling toward the waking city",
      "Lightning briefly turned the morning hills into silhouettes",
      "The storm made this morning feel dramatic",
      "Heavy skies deserve a slower start today",
      "Thunder is rumbling beyond your neighborhood this morning"
    ]
  },
  "afternoon": {
    "clear": [
      "Afternoon sunshine has saved its best for you",
      "These blue skies make the afternoon feel generous",
      "Sunlit streets are giving the city a lift",
      "Warm light is stretching across the Delta",
      "There is still plenty of brightness outside",
      "Clear skies make this afternoon break well earned",
      "The riverfront is sparkling in afternoon sunlight",
      "Today looks good beneath this afternoon blue",
      "Even the open fields seem brighter this afternoon",
      "Your afternoon found its golden hour early"
    ],
    "cloudy": [
      "Clouds softened the busiest part of this afternoon",
      "That overcast sky makes an easy afternoon",
      "Silver daylight is settling over the river bends",
      "Cloud cover cooled the exposed afternoon sidewalks",
      "There is quiet charm in this gray afternoon",
      "Passing clouds keep changing the valley's expression",
      "The hills are fading gently this afternoon",
      "Muted skies offer a pause from the glare",
      "Afternoon light has turned wonderfully understated",
      "Cloud shadows are drifting across the levees"
    ],
    "rain": [
      "Afternoon showers are cooling the warm pavement",
      "Rain polished the storefront glass beautifully",
      "Those puddles are carrying little pieces of sky",
      "Your afternoon has a steady, calming rhythm",
      "The riverfront looks different beneath the rain",
      "Showers are giving the city a welcome reset",
      "That rain-cooled air must feel refreshing",
      "Wet streets are catching every passing color",
      "The clouds brought a welcome pause to today",
      "Rain is moving across the valley in silver"
    ],
    "snow": [
      "A few flakes changed this afternoon completely",
      "Winter light is resting softly on the rooftops",
      "Those scattered flakes make the levees look distant",
      "Cold air sharpened the afternoon view",
      "Snow showers are softening the city's edges",
      "An early dusk arrived beneath these flakes",
      "Your afternoon carries a rare winter calm",
      "Frost is holding onto the shaded lawns",
      "The valley looks quietly different under snowfall",
      "Small flurries drift above the afternoon riverfront"
    ],
    "storm": [
      "Thunderheads are building over the western fields",
      "That gusty afternoon calls for a little shelter",
      "The sky turned the commute a shade darker",
      "Rain is approaching with a low rolling soundtrack",
      "Lightning flickered beyond the distant rooftops",
      "The wind has given the trees plenty to say",
      "Storm clouds are folding over the Delta",
      "Your afternoon has a dramatic sky overhead",
      "A sudden rumble makes the day feel cinematic",
      "The valley is waiting out another passing storm"
    ]
  },
  "evening": {
    "clear": [
      "Sunset has left a little gold for you",
      "Evening light is turning the rooftops copper",
      "The Delta horizon is glowing just for a moment",
      "Those long shadows make the streets feel peaceful",
      "Your evening begins beneath an open sky",
      "Peach-colored light is lingering beyond the levees",
      "The last sunshine is making everything softer",
      "Clear dusk gives the hills a lovely outline",
      "Windows are glowing as daylight slips away",
      "The valley is holding its final ribbon of light"
    ],
    "cloudy": [
      "Violet clouds are gathering above the evening rooftops",
      "That slate-colored sky makes dusk feel slower",
      "Cloudbanks softened the last light outside",
      "Evening is settling beneath a gray-blue ceiling",
      "Muted twilight gives the river a quieter mood",
      "The horizon has faded into gentle lavender",
      "Low clouds are keeping the stars to themselves",
      "Your evening has a softer edge under these clouds",
      "Shadows are deepening beneath that layered sky",
      "The last evening colors are hiding behind clouds"
    ],
    "rain": [
      "Streetlights are drawing gold lines through evening rain",
      "Evening showers turned every window luminous",
      "Wet pavement is holding onto sunset colors",
      "That rain-softened hush suits this hour",
      "Your evening comes with a silver drizzle",
      "Raindrops are tracing quiet paths down the glass",
      "The sidewalks glow beneath the amber lamps",
      "Rain made the riverfront shimmer after dark",
      "Passing showers are cooling the evening air",
      "Those reflections make the wet streets beautiful"
    ],
    "snow": [
      "A few snowflakes are catching the last light",
      "Winter dusk is giving the rooftops a glow",
      "Frost is gathering along the garden fences",
      "Evening air feels crisp beneath those pale flakes",
      "Snow softened the streetlights into halos",
      "That powdery hush makes dusk feel special",
      "Cold blue light is settling over the lawns",
      "Your evening has a rare winter sparkle",
      "Flurries are drifting past the amber windows",
      "The rooftops are wearing a thin silver veil"
    ],
    "storm": [
      "Thunder is rolling beyond the darkening riverfront",
      "Storm clouds swallowed the last orange light",
      "Evening wind is stirring every roadside tree",
      "Lightning briefly brightened the eastern horizon",
      "Rain is sweeping through the streetlight glow",
      "Those heavy clouds changed the whole skyline",
      "Your evening arrives with a distant rumble",
      "The sky is flashing beyond the levees",
      "Dark rain bands are closing in over town",
      "The storm is moving past the neighborhoods"
    ]
  },
  "late": {
    "clear": [
      "Moonlight has found the quiet side of town",
      "Stars are showing off above the Delta tonight",
      "That clear sky makes staying up worthwhile",
      "The river is holding a little moonlight",
      "Your night begins beneath a generous scatter of stars",
      "Cool air and clear skies make a lovely pairing",
      "Rooftops look peaceful under this open night sky",
      "The constellations are brighter than the streetlights",
      "Night arrived with every star in place",
      "Silver moonlight is finding its way indoors"
    ],
    "cloudy": [
      "Clouds tucked the moon out of sight",
      "Those low clouds are keeping the valley company",
      "The midnight sky is softer than usual tonight",
      "City lights are blurring beneath the cloud cover",
      "Your night settled under a quiet gray canopy",
      "The stars can wait behind these clouds",
      "Passing clouds are muting the distant glow",
      "Dark skies made the neighborhood feel smaller",
      "Moonlight is taking the night off tonight",
      "That overcast hush suits the late hours"
    ],
    "rain": [
      "Night rain is threading silver through the streetlights",
      "Raindrops are keeping time against the windows",
      "Wet pavement is glowing beneath the lamps",
      "Your late hours have a gentle rainy rhythm",
      "Showers are moving quietly beyond the storefronts",
      "The empty streets are shining after the rain",
      "Midnight drizzle softened the distant headlights",
      "Water is murmuring along the quiet curbside",
      "Rain is drawing delicate lines against the dark",
      "Those late showers make the city feel hushed"
    ],
    "snow": [
      "Moonlight turns the drifting flakes pale blue",
      "Frost is silvering the fences beneath the stars",
      "Snowflakes are crossing the sleeping rooftops",
      "Your night carries a little winter hush",
      "Ice crystals are sparkling beneath the porch lights",
      "Fresh snow is softening the distant streetlamps",
      "Winter air has sharpened the midnight sky",
      "Quiet flurries are crossing the Delta fields",
      "The sidewalks are fading beneath a white blanket",
      "That slow snowfall makes the city feel dreamlike"
    ],
    "storm": [
      "Thunder is moving beyond the sleeping neighborhoods",
      "Lightning is stitching silver across the clouds",
      "Heavy rain is drumming against the darkened windows",
      "Wind keeps the tree branches restless tonight",
      "A distant storm is flashing beyond the river",
      "Low thunder interrupted the midnight quiet",
      "Rain is moving through the empty streets",
      "Dark clouds are hiding the moon between flashes",
      "Gusts are sweeping across the sleeping valley",
      "The storm is rumbling somewhere beyond the fields"
    ]
  }
});

const UNKNOWN_WEATHER_VARIANTS = Object.freeze({
  "morning": [
    "Hope the morning is treating you kindly so far",
    "There is room for a good start today",
    "May this early hour feel entirely yours",
    "Ease into the morning at your own pace",
    "The day is opening with possibilities ahead",
    "Here is to a morning that feels like yours",
    "Take a breath; the morning can wait",
    "May today's first hours bring something good",
    "Your morning has space for a fresh beginning",
    "Let the day arrive without any hurry"
  ],
  "afternoon": [
    "Hope the afternoon has left room for you",
    "There is still time to make today your own",
    "Take a moment to enjoy this stretch of day",
    "The afternoon can unfold at your own pace",
    "May the remaining daylight be kind to you",
    "Here is a little pause in the busy hours",
    "Your day still has a few good turns ahead",
    "Let this afternoon feel lighter than expected",
    "Give yourself a moment between the moving parts",
    "There is no rush to finish the whole day"
  ],
  "evening": [
    "Hope the evening gives you room to unwind",
    "Let the day's noise settle somewhere behind you",
    "May the coming hours feel comfortably yours",
    "Evening is a good time to take stock",
    "You have made it to a softer part of today",
    "Let the evening meet you where you are",
    "There is comfort in slowing down for a while",
    "May tonight leave you feeling a little lighter",
    "Take the evening at a pace that fits",
    "Give yourself permission to call it a day"
  ],
  "late": [
    "Hope the quiet hours are treating you gently",
    "Let tonight move at a slower pace",
    "May the late hours bring you some peace",
    "There is no need to hurry through the night",
    "Take a breath; the day can rest now",
    "Your night has room for a quieter thought",
    "Let the world wait while you recharge",
    "May midnight find you feeling settled",
    "Give yourself a softer ending to today",
    "Rest easy; tomorrow can introduce itself later"
  ]
});

export const DASHBOARD_GREETING_VARIANT_COUNT =
  TIME_PERIODS.length * WEATHER_CATEGORIES.length * 10;

function stocktonParts(date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23'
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
    [95, 'Thunderstorm'], [96, 'Thunderstorm with hail'], [99, 'Thunderstorm with heavy hail']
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
