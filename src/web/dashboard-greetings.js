const TIME_PERIODS = Object.freeze(['morning', 'afternoon', 'evening', 'late']);
const WEATHER_CATEGORIES = Object.freeze(['clear', 'cloudy', 'rain', 'snow', 'storm']);

const WEATHER_GREETING_VARIANTS = Object.freeze({
  morning: Object.freeze({
    clear: Object.freeze([
      "Sunrise paints the valley in soft amber",
      "Golden light gathers along the Delta horizon",
      "Fresh daylight slips between quiet neighborhood trees",
      "Blue skies open gently over the Central Valley",
      "Warm sun finds rooftops before the morning rush",
      "Clear air gives distant hills a crisp outline",
      "Sunlit windows catch the first golden light",
      "An easy breeze moves through the waking city",
      "Daybreak puts a bright edge on familiar streets",
      "Pale sunshine brightens the fields beyond town"
    ]),
    cloudy: Object.freeze([
      "Silver cloud cover softens the waking valley",
      "Muted skies turn sunrise into quiet watercolor",
      "Low clouds leave morning light beautifully diffused",
      "Cloud shadows drift across neighborhood rooftops",
      "Soft gray light settles over the Delta",
      "Overcast skies lend the streets a gentle hush",
      "Layered clouds widen the early skyline",
      "Cool daylight filters through a pearl-colored sky",
      "Clouded hills fade into the distance",
      "Morning unfolds beneath a blanket of clouds"
    ]),
    rain: Object.freeze([
      "Rain stipples sidewalks with tiny silver reflections",
      "Fresh showers perfume the cool morning air",
      "Water threads quietly along the curbside gutters",
      "Raindrops bead across windshields beneath pale skies",
      "Wet pavement mirrors the first passing headlights",
      "A passing shower freshens the garden paths",
      "Rain whispers against windows overlooking quiet streets",
      "Damp leaves shine beneath the softened daylight",
      "Small puddles gather beside the waking sidewalks",
      "Drizzle draws silver lines across the windshield"
    ]),
    snow: Object.freeze([
      "A rare dusting brightens the valley rooftops",
      "Frost feathers the lawns before sunrise",
      "Pale flakes settle across the quiet sidewalks",
      "Winter air gives the morning a crystalline stillness",
      "Frosted branches catch the first cool light",
      "A thin white veil softens distant fields",
      "Ice crystals glimmer along shaded garden edges",
      "Snowfall hushes streets before the commute begins",
      "Cold rooftops shine beneath a pearl-gray sky",
      "Flurries drift past the waking neighborhood trees"
    ]),
    storm: Object.freeze([
      "Dark thunderheads gather beyond the Delta fields",
      "Gusts push restless branches across the morning sky",
      "Distant thunder rolls over the waking streets",
      "Heavy clouds press low above the rooftops",
      "Wind sweeps dry leaves into sudden spirals",
      "Lightning briefly outlines the eastern hills",
      "A rumbling sky unsettles the early quiet",
      "Storm light turns familiar blocks a deep blue",
      "Rain curtains move across the valley horizon",
      "The morning breaks beneath restless storm clouds"
    ])
  }),
  afternoon: Object.freeze({
    clear: Object.freeze([
      "Bright sun warms the riverfront and streets",
      "High blue skies stretch above the valley",
      "Sunlight sharpens every edge along the levees",
      "Warm afternoons make the orchards shimmer",
      "Clear light spills across the city rooftops",
      "The Delta glitters beneath an open sky",
      "Sunlit fields glow beyond the neighborhood",
      "A dry breeze crosses the sunlit sidewalks",
      "Bright daylight lingers across familiar corners",
      "Afternoon warmth settles over the valley"
    ]),
    cloudy: Object.freeze([
      "Broad clouds soften the afternoon's sharp edges",
      "Gray light drifts across the river bends",
      "The sun hides behind a layered ceiling",
      "Muted daylight gives the valley a quiet tone",
      "Cloud cover cools the exposed streets",
      "The skyline fades beneath a soft gray veil",
      "Passing shadows move across the open fields",
      "A subdued sky stretches over the Delta",
      "Silver light rests on the afternoon rooftops",
      "Clouds gather without dimming the day's calm"
    ]),
    rain: Object.freeze([
      "Showers bead across the riverfront railings",
      "Rain darkens pavement into a glossy ribbon",
      "Water ripples through shallow roadside pools",
      "A cool shower interrupts the afternoon bustle",
      "Raindrops trace bright paths down the glass",
      "Wet branches sparkle beneath passing clouds",
      "Rainfall softens the distant traffic sounds",
      "Puddles catch fragments of the shifting sky",
      "A steady drizzle cools the warm sidewalks",
      "Rain sweeps gently across the valley"
    ]),
    snow: Object.freeze([
      "Sparse flakes wander through the mild daylight",
      "A brief flurry dusts the shaded lawns",
      "Cold air sharpens the afternoon horizon",
      "Frosty branches stand against a pale sky",
      "Snow grains scatter over quiet garden beds",
      "Winter clouds release a delicate white veil",
      "Fresh flakes brighten the darker rooftops",
      "Rare snowfall muffles the neighborhood traffic",
      "Ice-blue light settles across the distant fields",
      "Soft flurries drift above the afternoon streets"
    ]),
    storm: Object.freeze([
      "Thunderheads stack above the western valley",
      "Sudden gusts rattle the sun-baked leaves",
      "Dark skies gather over the afternoon commute",
      "Lightning flickers beyond the low rooftops",
      "A sharp wind races down the streets",
      "Heavy rain marches across the open fields",
      "The air turns still before another rumble",
      "Storm shadows sweep across the Delta horizon",
      "Distant thunder deepens the afternoon quiet",
      "Rain bands approach beneath a charcoal sky"
    ])
  }),
  evening: Object.freeze({
    clear: Object.freeze([
      "Amber light settles along the river bends",
      "Sunset warms the brickwork with copper tones",
      "The western sky glows above the Delta",
      "Long shadows stretch across familiar front porches",
      "Golden rooftops catch the last clear sunlight",
      "Evening air carries the day's warmth gently",
      "Peach light fades behind the distant hills",
      "Clear dusk leaves the horizon beautifully open",
      "Windows glow as sunlight slips away",
      "The valley holds one final ribbon of gold"
    ]),
    cloudy: Object.freeze([
      "Violet clouds gather above the evening rooftops",
      "Twilight dims beneath a layered gray sky",
      "Cloudbanks soften the last light over town",
      "The horizon fades into muted lavender",
      "Evening shadows deepen under quiet cloud cover",
      "A silver dusk settles along the river",
      "The sky turns slate beyond the rooftops",
      "Dimming light brushes the clouds with mauve",
      "Evening arrives beneath a soft charcoal veil",
      "Low clouds blur the last distant colors"
    ]),
    rain: Object.freeze([
      "Evening showers turn streetlights into soft halos",
      "Rain glosses the sidewalks beneath amber lamps",
      "Droplets shimmer along the quiet windowpanes",
      "Wet asphalt reflects the fading peach sky",
      "Passing rain cools the evening air",
      "Water murmurs through the roadside drains",
      "Rain settles over the riverfront in silver threads",
      "A damp breeze carries the scent of pavement",
      "Fine drizzle blurs the far streetlights",
      "Puddles mirror the first lights of evening"
    ]),
    snow: Object.freeze([
      "Rare flakes drift beneath the fading amber sky",
      "Frost gathers quietly along the garden fences",
      "Snow dusts the rooftops in soft blue light",
      "Evening cold gives the valley a glassy calm",
      "Pale flakes cross the last lighted windows",
      "Winter dusk lays silver over the fields",
      "A powdery hush settles across shaded paths",
      "Snowfall softens the streetlights into halos",
      "The evening sky frames a few drifting flakes",
      "Ice-blue twilight rests on the rooftops"
    ]),
    storm: Object.freeze([
      "Thunder rolls beyond the darkening riverfront",
      "Storm clouds swallow the last orange light",
      "Wind pushes rain beneath the porch lights",
      "Distant lightning flashes across the eastern sky",
      "Evening gusts shake the tall roadside trees",
      "Heavy clouds press against the purple horizon",
      "Rain sweeps through the amber streetlight glow",
      "A storm builds beyond the quiet neighborhoods",
      "The sky rumbles while windows turn golden",
      "Dark rain bands cross the evening horizon"
    ])
  }),
  late: Object.freeze({
    clear: Object.freeze([
      "Stars emerge above the quiet valley rooftops",
      "Moonlight lays a cool path across the river",
      "The night sky opens over sleeping streets",
      "Distant lights glimmer beneath crisp constellations",
      "A clear horizon frames the late-night calm",
      "Silver moonlight touches the silent gardens",
      "Cool air drifts beneath a wide dark sky",
      "Starlight gathers over the Delta after midnight",
      "Rooftops rest beneath an endless indigo sky",
      "Night settles with the stars sharply visible"
    ]),
    cloudy: Object.freeze([
      "Clouds veil the moon above the sleeping valley",
      "Dim skies blur the faraway city lights",
      "A low ceiling hides the brightest stars",
      "Night clouds drift over silent neighborhood blocks",
      "The moon fades behind a slate-colored veil",
      "Soft cloud cover mutes the distant glow",
      "Darkness gathers beneath a quiet overcast sky",
      "Passing clouds soften the midnight skyline",
      "Low clouds merge with the distant hills",
      "The night feels hushed beneath heavy clouds"
    ]),
    rain: Object.freeze([
      "Night rain threads silver through the streetlights",
      "Drops tap softly against the sleeping windows",
      "Wet pavement holds the glow of passing lamps",
      "A late shower cools the quiet streets",
      "Rain gathers along the empty curbside channels",
      "Midnight drizzle blurs the distant headlights",
      "Water glimmers beneath the neighborhood lamps",
      "Rainfall settles into a steady nighttime rhythm",
      "Thin rivulets trace the roadside after dark",
      "Showers move quietly beyond the closed storefronts"
    ]),
    snow: Object.freeze([
      "Moonlight turns the rare snowfall pale blue",
      "Frost silvers the fences beneath quiet stars",
      "Snowflakes drift across the sleeping rooftops",
      "A cold hush blankets the empty sidewalks",
      "Ice crystals sparkle beneath the porch lights",
      "Fresh flakes soften the distant streetlights",
      "Winter air sharpens the midnight skyline",
      "Snow settles where sidewalks meet gardens",
      "The valley glows beneath a thin white veil",
      "Quiet flurries cross the darkened Delta fields"
    ]),
    storm: Object.freeze([
      "Thunder rolls above the sleeping neighborhoods",
      "Lightning stitches the clouds with brief silver",
      "Heavy rain drums against the darkened windows",
      "Wind rattles branches beneath the midnight sky",
      "A distant storm flashes beyond the river",
      "Low thunder shakes the silence after midnight",
      "Rain lashes the empty streets in waves",
      "Dark clouds obscure the moon between flashes",
      "Gusts sweep through the quiet valley blocks",
      "The storm recedes beyond the sleeping fields"
    ])
  })
});

const UNKNOWN_WEATHER_VARIANTS = Object.freeze({
  morning: Object.freeze([
    "The valley wakes beneath a fresh quiet sky",
    "A new day opens across familiar streets",
    "First light finds the river moving slowly",
    "The neighborhood stirs as daylight arrives",
    "Morning offers a clean slate and breathing room",
    "Early calm makes space for good things",
    "A steady start leaves the day wide open",
    "The city eases into its morning rhythm",
    "Light spreads gently across the waking valley",
    "A quiet beginning gives today room to unfold"
  ]),
  afternoon: Object.freeze([
    "The afternoon still has room for discovery",
    "Daylight holds steady above the valley",
    "Familiar streets look different in afternoon light",
    "There's plenty of day left to enjoy",
    "Time moves easily through the afternoon hours",
    "An open afternoon invites a thoughtful pause",
    "The day keeps unfolding beyond the rooftops",
    "A calm stretch of daylight lies ahead",
    "Let the afternoon find its own pace",
    "The bright hours leave room to reset"
  ]),
  evening: Object.freeze([
    "Evening opens a quieter chapter of the day",
    "The river settles beneath the fading light",
    "Daylight gives way to slower moments",
    "A peaceful dusk creates room to unwind",
    "The sky softens as the city slows",
    "Evening leaves space for a gentle reset",
    "The day's edges blur into a calmer pace",
    "Quiet hours gather around the neighborhood",
    "A slower rhythm begins across the valley",
    "Let the evening settle at its own pace"
  ]),
  late: Object.freeze([
    "Midnight leaves the valley wrapped in quiet",
    "Night stretches softly beyond the rooftops",
    "Late hours bring room to breathe",
    "The city rests beneath a deep sky",
    "Quiet streets make space for reflection",
    "The night unfolds without asking much",
    "Stillness settles over the sleeping neighborhood",
    "There's time to let today drift away",
    "Moonless hours hold their own kind of calm",
    "The valley slows beneath the distant lights"
  ])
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
