export const STOCKTON_TIME_ZONE = 'America/Los_Angeles';
export const STOCKTON_LOCATION = Object.freeze({ latitude: 37.9577, longitude: -121.2908 });

/*
 * These are the clear-sky reference colors for Stockton's Central Valley light.
 * Swatches run from the deeper inner color to the brighter outer highlight.
 * The runtime generator shifts them for the actual solar phase and current weather.
 */
export const STOCKTON_PALETTES = Object.freeze({
  night: ['#101A2B', '#202F49', '#40536D', '#7C7180', '#C69A79'],
  'pre-dawn': ['#171D30', '#303A55', '#59627C', '#8E8798', '#C5A4A0'],
  dawn: ['#253447', '#53687F', '#9AA6B4', '#D7B8A8', '#F5D0AB'],
  morning: ['#203A50', '#426D86', '#83A9BC', '#C8D5D1', '#F2D6B2'],
  midday: ['#12385B', '#286B99', '#5FA6CE', '#A9D0E0', '#F3E9D4'],
  afternoon: ['#20394F', '#456D7C', '#819F9D', '#C2B58F', '#EBD2A8'],
  'golden-hour': ['#292943', '#62465C', '#A96862', '#D99568', '#F4C58A'],
  'blue-hour': ['#17243A', '#34445F', '#657186', '#A18D91', '#D1AE9A'],
});

const BASE_SETTINGS = Object.freeze({
  tilt: 1,
  spacing: 0.95,
  spread: 1.55,
  stretch: 1.07,
  sharpness: 1.05,
  heat: 1,
  fill: 0.29,
  haze: 0.25,
  shimmer: 1.05,
  speed: 1.5,
  grain: 0.34,
});

const WEATHER_TUNING = Object.freeze({
  clear:   { hue: 2,   saturation: 1.13, lightness: 0.018, tint: '#F4D8B5', tintMix: 0.025 },
  cloudy:  { hue: -5,  saturation: 0.86, lightness: -0.012, tint: '#8998A8', tintMix: 0.085 },
  fog:     { hue: -10, saturation: 0.58, lightness: 0.075, tint: '#C3CED5', tintMix: 0.19 },
  rain:    { hue: -11, saturation: 0.82, lightness: -0.045, tint: '#405C73', tintMix: 0.13 },
  snow:    { hue: -17, saturation: 0.68, lightness: 0.085, tint: '#BBD2E2', tintMix: 0.19 },
  storm:   { hue: -21, saturation: 0.73, lightness: -0.082, tint: '#30425D', tintMix: 0.19 },
  unknown: { hue: 0,   saturation: 1,    lightness: 0,      tint: '#FFFFFF', tintMix: 0 },
});

const PHASE_SETTINGS = Object.freeze({
  night: { speed: 0.68, grain: 0.22, fill: 0.22, haze: 0.18 },
  'pre-dawn': { speed: 0.78, grain: 0.24, haze: 0.36, sharpness: 0.9 },
  dawn: { speed: 0.92, grain: 0.27, haze: 0.44, sharpness: 0.91 },
  morning: { speed: 1.08, grain: 0.3, haze: 0.35, sharpness: 0.96 },
  midday: { speed: 1.42, grain: 0.38, fill: 0.33, haze: 0.18, sharpness: 1.08 },
  afternoon: { speed: 1.16, grain: 0.33, heat: 1.04, haze: 0.22 },
  'golden-hour': { speed: 0.94, grain: 0.3, heat: 1.22, haze: 0.32, shimmer: 1.14 },
  'blue-hour': { speed: 0.76, grain: 0.24, heat: 0.88, haze: 0.25, shimmer: 0.92 },
});

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function stocktonParts(date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: STOCKTON_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  return Object.fromEntries(parts.map((part) => [part.type, part.value]));
}

function stocktonUtcOffsetMinutes(date) {
  const name = new Intl.DateTimeFormat('en-US', {
    timeZone: STOCKTON_TIME_ZONE,
    timeZoneName: 'longOffset',
  }).formatToParts(date).find((part) => part.type === 'timeZoneName')?.value || 'GMT';
  const match = name.match(/GMT([+-])(\d{2}):(\d{2})/);
  if (!match) return 0;
  const sign = match[1] === '-' ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3]));
}

function dayOfYear(year, month, day) {
  return Math.floor((Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 1)) / 86400000) + 1;
}

function equationOfTimeAndDeclination(day) {
  const gamma = (2 * Math.PI / 365) * (day - 1);
  const eot = 229.18 * (
    0.000075 +
    0.001868 * Math.cos(gamma) -
    0.032077 * Math.sin(gamma) -
    0.014615 * Math.cos(2 * gamma) -
    0.040849 * Math.sin(2 * gamma)
  );
  const declination =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);
  return { eot, declination };
}

function hourAngleForElevation(latitude, declination, elevationDegrees) {
  const latitudeRadians = latitude * DEG;
  const elevationRadians = elevationDegrees * DEG;
  const numerator = Math.sin(elevationRadians) -
    Math.sin(latitudeRadians) * Math.sin(declination);
  const denominator = Math.cos(latitudeRadians) * Math.cos(declination);
  return Math.acos(clamp(numerator / denominator, -1, 1)) * RAD;
}

/** Approximate local sunrise, solar noon and sunset for Stockton on the supplied date. */
export function getStocktonSunTimes(date = new Date()) {
  const parts = stocktonParts(date);
  const year = Number(parts.year);
  const month = Number(parts.month);
  const day = Number(parts.day);
  const { eot, declination } = equationOfTimeAndDeclination(dayOfYear(year, month, day));
  const utcOffset = stocktonUtcOffsetMinutes(date);
  const standardMeridian = utcOffset / 4;
  const solarNoon = 720 - eot - 4 * (STOCKTON_LOCATION.longitude - standardMeridian);
  const sunriseAngle = hourAngleForElevation(STOCKTON_LOCATION.latitude, declination, -0.833);
  const civilAngle = hourAngleForElevation(STOCKTON_LOCATION.latitude, declination, -6);
  return Object.freeze({
    solarNoon,
    sunrise: solarNoon - sunriseAngle * 4,
    sunset: solarNoon + sunriseAngle * 4,
    civilDawn: solarNoon - civilAngle * 4,
    civilDusk: solarNoon + civilAngle * 4,
    utcOffsetMinutes: utcOffset,
  });
}

export function getStocktonMinuteOfDay(date = new Date()) {
  const parts = stocktonParts(date);
  return Number(parts.hour || 0) * 60 + Number(parts.minute || 0);
}

export function getStocktonTimePhase(date = new Date()) {
  const minute = getStocktonMinuteOfDay(date);
  const sun = getStocktonSunTimes(date);
  if (minute < sun.sunrise - 90) return 'night';
  if (minute < sun.sunrise - 35) return 'pre-dawn';
  if (minute < sun.sunrise + 60) return 'dawn';
  if (minute < sun.solarNoon - 90) return 'morning';
  if (minute < sun.solarNoon + 90) return 'midday';
  if (minute < sun.sunset - 60) return 'afternoon';
  if (minute < sun.sunset + 25) return 'golden-hour';
  if (minute < sun.sunset + 90) return 'blue-hour';
  return 'night';
}

export function stocktonWeatherPaletteCategory(weather) {
  if (weather?.weatherCode === null || weather?.weatherCode === undefined || weather?.weatherCode === '') return 'unknown';
  const code = Number(weather.weatherCode);
  if (!Number.isFinite(code)) return 'unknown';
  if (code === 0) return 'clear';
  if (code === 45 || code === 48) return 'fog';
  if ((code >= 1 && code <= 3)) return 'cloudy';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95 && code <= 99) return 'storm';
  return 'unknown';
}

function hexToRgb(hex) {
  const value = String(hex).replace('#', '');
  return [
    parseInt(value.slice(0, 2), 16) / 255,
    parseInt(value.slice(2, 4), 16) / 255,
    parseInt(value.slice(4, 6), 16) / 255,
  ];
}

function rgbToHsl([r, g, b]) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let hue = 0;
  const lightness = (max + min) / 2;
  let saturation = 0;
  if (delta) {
    saturation = delta / (1 - Math.abs(2 * lightness - 1));
    if (max === r) hue = ((g - b) / delta) % 6;
    else if (max === g) hue = (b - r) / delta + 2;
    else hue = (r - g) / delta + 4;
    hue *= 60;
  }
  return [((hue + 360) % 360), saturation, lightness];
}

function hslToHex([h, s, l]) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let rgb;
  if (h < 60) rgb = [c, x, 0];
  else if (h < 120) rgb = [x, c, 0];
  else if (h < 180) rgb = [0, c, x];
  else if (h < 240) rgb = [0, x, c];
  else if (h < 300) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  return '#' + rgb.map((channel) => Math.round((channel + m) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
}

function mixHex(first, second, amount) {
  const a = hexToRgb(first);
  const b = hexToRgb(second);
  return hslToHex(rgbToHsl(a.map((value, index) => value + (b[index] - value) * amount)));
}

function finiteNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function weatherSignature(weather) {
  if (!weather) return 'unknown';
  const temperature = finiteNumber(weather.temperatureF);
  const cloudCover = finiteNumber(weather.cloudCoverPercent);
  const precipitation = finiteNumber(weather.precipitationMm);
  const rain = finiteNumber(weather.rainMm);
  const showers = finiteNumber(weather.showersMm);
  const snowfall = finiteNumber(weather.snowfallCm);
  const humidity = finiteNumber(weather.humidity);
  const wind = finiteNumber(weather.windMph);
  return [
    weather.weatherCode ?? 'x',
    temperature === null ? 'x' : Math.round(temperature),
    cloudCover === null ? 'x' : Math.round(cloudCover / 10) * 10,
    precipitation === null ? 'x' : Math.round(precipitation * 2) / 2,
    rain === null ? 'x' : Math.round(rain * 2) / 2,
    showers === null ? 'x' : Math.round(showers * 2) / 2,
    snowfall === null ? 'x' : Math.round(snowfall * 10) / 10,
    humidity === null ? 'x' : Math.round(humidity / 10) * 10,
    wind === null ? 'x' : Math.round(wind / 5) * 5,
  ].join(':');
}

function generateWeatherAdjustedColors(baseColors, weather) {
  const category = stocktonWeatherPaletteCategory(weather);
  const tuning = WEATHER_TUNING[category] || WEATHER_TUNING.unknown;
  const cloudValue = finiteNumber(weather?.cloudCoverPercent);
  const cloudCover = cloudValue === null ? null : clamp(cloudValue / 100, 0, 1);
  const temperature = finiteNumber(weather?.temperatureF);
  const precipitation = [
    weather?.precipitationMm,
    weather?.rainMm,
    weather?.showersMm,
  ].reduce((sum, amount) => {
    const value = finiteNumber(amount);
    return sum + (value === null ? 0 : Math.max(0, value));
  }, 0);
  const humidityValue = finiteNumber(weather?.humidity);
  const humidity = humidityValue === null ? 0 : clamp(humidityValue / 100, 0, 1);
  const wind = finiteNumber(weather?.windMph) ?? 0;

  const temperatureHue = temperature === null ? 0
    : temperature >= 95 ? 6
      : temperature >= 82 ? 3
        : temperature <= 38 ? -7
          : temperature <= 48 ? -4 : 0;
  const cloudSaturation = cloudCover === null ? 1 : 1 - cloudCover * 0.2;
  const cloudLightness = cloudCover === null ? 0 : -cloudCover * 0.018;
  const rainDepth = clamp(precipitation / 6, 0, 1) * (category === 'rain' || category === 'storm' ? 0.045 : 0.012);
  const humidityDesaturation = humidity > 0.82 ? (humidity - 0.82) * 0.18 : 0;
  const windHue = wind >= 24 ? -2 : 0;

  return baseColors.map((color, index) => {
    let [hue, saturation, lightness] = rgbToHsl(hexToRgb(color));
    hue = (hue + tuning.hue + temperatureHue + windHue + 360) % 360;
    saturation = clamp(saturation * tuning.saturation * cloudSaturation - humidityDesaturation, 0, 1);
    lightness = clamp(lightness + tuning.lightness + cloudLightness - rainDepth, 0.035, 0.94);
    let adjusted = hslToHex([hue, saturation, lightness]);
    let tintMix = tuning.tintMix;
    if (category === 'snow' && Number(weather?.snowfallCm) > 0) tintMix = Math.min(0.28, tintMix + 0.04);
    if (category === 'storm' && precipitation > 2) tintMix = Math.min(0.28, tintMix + 0.035);
    adjusted = mixHex(adjusted, tuning.tint, tintMix);
    // Keep the brightest swatch a little warmer so the heatwave retains a natural rim.
    if (index === baseColors.length - 1 && (category === 'clear' || category === 'cloudy')) {
      adjusted = mixHex(adjusted, '#F2D2AC', category === 'clear' ? 0.04 : 0.018);
    }
    return adjusted;
  });
}

/**
 * Generate one shared Stockton palette from the actual local solar phase
 * and Open-Meteo current conditions. Every dashboard background consumes
 * this same ordered five-color result.
 */
export function getStocktonAppearanceAt(date = new Date(), weather = null) {
  const phase = getStocktonTimePhase(date);
  const settings = { ...BASE_SETTINGS, ...(PHASE_SETTINGS[phase] || {}) };
  const palette = generateWeatherAdjustedColors(STOCKTON_PALETTES[phase], weather);
  const category = stocktonWeatherPaletteCategory(weather);
  if (category === 'fog') settings.haze = Math.max(settings.haze, 0.46);
  else if (category === 'rain') settings.haze = Math.max(settings.haze, 0.38);
  else if (category === 'storm') {
    settings.haze = Math.max(settings.haze, 0.43);
    settings.heat *= 0.88;
  } else if (category === 'snow') {
    settings.haze = Math.max(settings.haze, 0.4);
    settings.speed *= 0.88;
  } else if (category === 'cloudy') settings.sharpness *= 0.92;

  return Object.freeze({
    name: phase,
    colors: Object.freeze(palette),
    settings: Object.freeze(settings),
    weatherCategory: category,
    key: phase + ':' + weatherSignature(weather),
  });
}

export function generateStocktonPalette(date = new Date(), weather = null) {
  return getStocktonAppearanceAt(date, weather).colors;
}
