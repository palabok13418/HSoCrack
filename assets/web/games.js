const root = document.getElementById('hso-games-page');
if (root) {
  let entries = [];
  let loaded = false;

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[character]);
  }

  function safeGamePath(value, base) {
    const raw = String(value || '').trim();
    if (!raw || raw.startsWith('/') || raw.startsWith('\\') || /^[a-z]+:/i.test(raw) ||
        raw.split(/[\\/]/).some((part) => part === '..' || part === '.')) return '';
    const url = new URL(raw, base);
    if (url.origin !== location.origin || !url.pathname.startsWith(new URL('games/', document.baseURI).pathname)) return '';
    return url.href;
  }

  function render() {
    const cards = entries.map((game) => {
      const icon = safeGamePath(game.icon, new URL('games/', document.baseURI));
      const title = String(game.title || game.name || 'Untitled game');
      const genre = String(game.genre || 'Uncategorized');
      const accessible = Boolean(safeGamePath(game.entry, new URL('games/', document.baseURI)));
      return '<button class="hso-game-card" type="button" data-game-id="' + esc(game.id) +
        '" aria-label="Launch ' + esc(title) + '"' + (accessible ? '' : ' disabled') + '>' +
        '<span class="hso-game-art">' + (icon
          ? '<img src="' + esc(icon) + '" alt="" loading="lazy">'
          : '<span class="hso-game-art-placeholder" aria-hidden="true">🎮</span>') +
        '</span><span class="hso-game-name">' + esc(title) + '</span>' +
        '<span class="hso-game-genre">' + esc(genre) + '</span></button>';
    }).join('');

    root.innerHTML = '<header class="hso-page-heading"><div><h1>Games</h1>' +
      '<p>Your game library, ready to launch in a focused chromeless window.</p></div></header>' +
      (cards
        ? '<div class="hso-games-grid" aria-label="Games">' + cards + '</div>'
        : '<div class="hso-empty-state"><strong>Your game library is ready for its catalogue</strong>' +
          '<p>Games will appear here when the games folder and catalogue entries are added to the repository.</p></div>') +
      '<p class="hso-status-line" id="hso-games-status" role="status" aria-live="polite"></p>';
  }

  async function load() {
    if (loaded) return;
    loaded = true;
    try {
      const manifestUrl = new URL('games/catalog.json', document.baseURI);
      const response = await fetch('/api/games/catalog', { credentials: 'same-origin', cache: 'no-store', headers: { accept: 'application/json' } });
      if (!response.ok) throw new Error('GAME_CATALOG_UNAVAILABLE');
      const payload = await response.json();
      const rows = Array.isArray(payload) ? payload : payload.games;
      if (!Array.isArray(rows)) throw new Error('GAME_CATALOG_INVALID');
      entries = rows.filter((game) => game && typeof game === 'object' &&
        /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(String(game.id || '')) &&
        typeof game.entry === 'string').slice(0, 120);
    } catch (error) {
      entries = [];
      const status = root.querySelector('#hso-games-status');
      if (status) status.textContent = 'The games catalogue is not installed yet.';
    }
    render();
  }

  root.addEventListener('click', (event) => {
    const button = event.target?.closest?.('[data-game-id]');
    if (!button || button.disabled || !root.contains(button)) return;
    const game = entries.find((item) => String(item.id) === button.dataset.gameId);
    if (!game) return;
    const entry = safeGamePath(game.entry, new URL('games/', document.baseURI));
    if (!entry) return;
    const popup = window.open(entry, 'hsocrack-game-' + game.id,
      'popup=yes,width=1280,height=820,resizable=yes,scrollbars=no,toolbar=no,menubar=no,location=no,status=no');
    if (!popup) {
      const status = root.querySelector('#hso-games-status');
      if (status) status.textContent = 'Allow pop-ups for HSoCrack to launch this game.';
      return;
    }
    try { popup.focus(); } catch {}
  });

  window.HSoGames = Object.freeze({ activate: load, reload: () => { loaded = false; void load(); } });
  render();
}