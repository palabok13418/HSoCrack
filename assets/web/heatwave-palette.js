export const STOCKTON_TIME_ZONE = 'America/Los_Angeles';

export const STOCKTON_PALETTES = {
  midnight: ['#0F1626', '#1B2945', '#2E4566', '#5A7491', '#B9CDE0'],
  morning: ['#243440', '#526D7A', '#9BB1B8', '#E6CDB5', '#F7B984'],
  midday: ['#0F2F4F', '#1F6396', '#4E9CD1', '#A8D4EC', '#F5EFE1'],
  afternoon: ['#2D3530', '#526952', '#8C9A63', '#D4B46A', '#F5DCB0'],
  sunset: ['#1E1633', '#6E2448', '#C94C4C', '#F28C38', '#FFD480'],
  night: ['#0E1729', '#1D3557', '#466185', '#B0724E', '#F2B866'],
};

const BASE_SETTINGS = {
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
  grain: 0.39,
};

const PHASES = [
  { name: 'midnight', start: 0 },
  { name: 'morning', start: 7 * 60 },
  { name: 'midday', start: 11 * 60 + 30 },
  { name: 'afternoon', start: 14 * 60 + 30 },
  { name: 'sunset', start: 16 * 60 + 45 },
  { name: 'night', start: 19 * 60 + 30 },
];

export function getStocktonAppearanceAt(minuteOfDay) {
  const minute = ((Math.floor(Number(minuteOfDay) || 0) % 1440) + 1440) % 1440;
  let phase = PHASES[0];
  for (const candidate of PHASES) {
    if (minute >= candidate.start) phase = candidate;
    else break;
  }

  const settings = { ...BASE_SETTINGS };
  if (phase.name === 'morning') {
    settings.haze = 0.5;
    settings.sharpness = 0.85;
  } else if (phase.name === 'sunset') {
    settings.heat = 1.3;
  } else if (phase.name === 'night' || phase.name === 'midnight') {
    settings.speed = 0.7;
    settings.grain = 0.25;
  }

  return {
    name: phase.name,
    colors: [...STOCKTON_PALETTES[phase.name]],
    settings,
  };
}

export function getStocktonMinuteOfDay(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: STOCKTON_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const hour = Number(parts.find((part) => part.type === 'hour')?.value || 0);
  const minute = Number(parts.find((part) => part.type === 'minute')?.value || 0);
  return hour * 60 + minute;
}
