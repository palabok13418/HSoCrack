const heading = document.getElementById('dashboard-greeting');
let pending = false;

async function refreshGreeting() {
  if (!heading || pending || document.visibilityState === 'hidden') return;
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
    window.__hsoStocktonWeather = data.weather || null;
    document.dispatchEvent(new CustomEvent('hso:stockton-weather', {
      detail: { weather: window.__hsoStocktonWeather },
    }));
    if (typeof data.message === 'string' && data.message) {
      heading.textContent = data.message;
    }
  } catch {
    // Keep the server-rendered greeting if the weather service is unavailable.
  } finally {
    pending = false;
  }
}

refreshGreeting();
const refreshTimer = window.setInterval(refreshGreeting, 5 * 60 * 1000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refreshGreeting();
});
window.addEventListener('pagehide', () => window.clearInterval(refreshTimer), { once: true });
