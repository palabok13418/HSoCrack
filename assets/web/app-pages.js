const pages = ['home', 'music', 'games', 'movies'];
const main = document.querySelector('.dashboard-main');
const links = [...document.querySelectorAll('[data-hso-page-link]')];
const views = [...document.querySelectorAll('[data-hso-page]')];

function normalizePage(value) {
  const page = String(value || '').trim().toLowerCase();
  return pages.includes(page) ? page : 'home';
}

function setPage(value, { updateHash = true } = {}) {
  const page = normalizePage(value);
  if (!main) return;
  main.dataset.activePage = page;
  const musicActive = page === 'music';
  document.body?.classList.toggle('hso-music-page-active', musicActive);
  document.documentElement?.classList.toggle('hso-music-page-active', musicActive);
  for (const link of links) {
    const active = link.dataset.hsoPageLink === page;
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  for (const view of views) {
    const active = view.dataset.hsoPage === page;
    view.hidden = !active;
    view.setAttribute('aria-hidden', String(!active));
  }
  if (updateHash && window.location.hash !== '#' + page) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search + '#' + page);
  }
  window.dispatchEvent(new CustomEvent('hso:pagechange', { detail: { page } }));
  if (page === 'movies') window.HSoMovies?.activate?.();
  if (page === 'games') window.HSoGames?.activate?.();
  if (page === 'music') window.HSoMusic?.activate?.();
}

for (const link of links) {
  link.addEventListener('click', (event) => {
    event.preventDefault();
    setPage(link.dataset.hsoPageLink);
  });
}

window.addEventListener('hashchange', () => {
  setPage(window.location.hash.slice(1), { updateHash: false });
});

window.HSoCrackPages = Object.freeze({
  current: () => main?.dataset.activePage || 'home',
  set: setPage,
});

const initial = normalizePage(window.location.hash.slice(1));
setPage(initial);
