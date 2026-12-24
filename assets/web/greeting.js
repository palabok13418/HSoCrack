import { generateLocalGreeting } from './greeting-ai.js?v=onnxruntime-1310-dev-20261224';

const heading = document.getElementById('dashboard-greeting');
const weatherLine = document.getElementById('dashboard-weather');
const localUpdateLine = document.getElementById('dashboard-local-update');
let pending = false;
let localGreetingPending = false;

async function enhanceGreeting(salutation, weather) {
  if (localGreetingPending || !heading || !salutation) return;
  localGreetingPending = true;
  try {
    const generated = await generateLocalGreeting(heading.dataset.name || 'Member', salutation, weather);
    if (generated && heading.textContent === salutation) {
      heading.textContent = generated;
    }
  } catch {
    // The plain time-of-day salutation remains available if local WebGPU inference is unavailable.
  } finally {
    localGreetingPending = false;
  }
}

async function refreshGreeting() {
  if (pending || document.visibilityState === 'hidden') return;
  pending = true;
  try {
    const response = await fetch('/api/dashboard/greeting', {
      headers: { accept: 'application/json' },
      cache: 'no-store',
      credentials: 'same-origin',
    });
    if (response.status === 401) return;
    if (!response.ok) throw new Error('Greeting service unavailable');
    const data = await response.json();
    if (typeof data.message === 'string' && data.message) {
      heading.textContent = data.message;
      void enhanceGreeting(data.message, data.weather);
    }
    if (data.localUpdate && typeof data.localUpdate.text === 'string' && typeof data.localUpdate.url === 'string') {
      const target = new URL(data.localUpdate.url);
      if (target.protocol === 'https:' &&
          ['estockton.com', 'www.estockton.com', 'stocktonia.org', 'www.stocktonia.org'].includes(target.hostname)) {
        const link = document.createElement('a');
        link.href = target.toString();
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = data.localUpdate.text;
        localUpdateLine.replaceChildren(link);
        localUpdateLine.hidden = false;
      } else {
        localUpdateLine.replaceChildren();
        localUpdateLine.hidden = true;
      }
    } else {
      localUpdateLine.replaceChildren();
      localUpdateLine.hidden = true;
    }

    if (data.weather) {
      const temperature = Number.isFinite(Number(data.weather.temperatureF))
        ? Math.round(Number(data.weather.temperatureF)) + '°F'
        : '';
      const feelsLike = Number.isFinite(Number(data.weather.apparentTemperatureF))
        ? ' · feels like ' + Math.round(Number(data.weather.apparentTemperatureF)) + '°F'
        : '';
      weatherLine.textContent = [
        'Stockton, CA',
        temperature,
        data.weather.condition,
        feelsLike,
      ].filter(Boolean).join(' · ');
      weatherLine.hidden = false;
    } else {
      weatherLine.textContent = 'Stockton, CA · Live weather is temporarily unavailable';
      weatherLine.hidden = false;
    }
  } catch {
    // Keep the server-rendered time-of-day greeting when the weather provider is unavailable.
  } finally {
    pending = false;
  }
}

refreshGreeting();
window.setInterval(refreshGreeting, 10 * 60 * 1000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refreshGreeting();
});
