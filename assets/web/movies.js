const root = document.getElementById('hso-movies-page');
if (root) {
  const state = { query: '', results: [], active: null, loading: false, error: '' };

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[character]);
  }

  function poster(value, size = 'w342') {
    const raw = String(value || '').trim();
    if (!raw) return '';
    try {
      const url = new URL(raw, 'https://image.tmdb.org');
      if (url.protocol !== 'https:') return '';
      if (url.origin === 'https://image.tmdb.org' && url.pathname.startsWith('/t/p/')) {
        return url.href.replace('/t/p/original/', '/t/p/' + size + '/');
      }
      if (['https://m.media-amazon.com', 'https://images-na.ssl-images-amazon.com'].includes(url.origin)) {
        return url.href;
      }
      return '';
    } catch { return ''; }
  }

  function titleOf(item) {
    return String(item?.title || item?.name || 'Untitled title');
  }

  function yearOf(item) {
    const date = String(item?.release_date || item?.first_air_date || '');
    const match = date.match(/^\d{4}/);
    return match ? match[0] : '';
  }

  function renderGrid() {
    if (state.loading) return '<div class="hso-empty-state"><strong>Searching Movies</strong><p>Loading matching titles…</p></div>';
    if (state.error) return '<div class="hso-empty-state"><strong>Could not load Movies</strong><p>' + esc(state.error) + '</p>' +
      '<button class="hso-media-button" type="button" data-movie-retry>Try again</button></div>';
    if (!state.results.length) return '<div class="hso-empty-state"><strong>Discover movies and series</strong>' +
      '<p>Search the catalogue by title. Movie discovery uses Mus-API; playback links are sent to official availability listings.</p></div>';
    return '<div class="hso-movies-grid">' + state.results.map((item, index) => {
      const image = poster(item.poster_path || item.posterUrl);
      return '<button class="hso-movie-card" type="button" data-movie-index="' + index + '">' +
        '<span class="hso-movie-poster">' + (image
          ? '<img src="' + esc(image) + '" alt="" loading="lazy">'
          : '<span class="hso-movie-art-placeholder" aria-hidden="true">▣</span>') +
        '</span><span class="hso-movie-copy"><strong>' + esc(titleOf(item)) + '</strong>' +
        '<small>' + esc(item.media_type === 'tv' ? 'TV Series' : 'Movie') +
        (yearOf(item) ? ' · ' + esc(yearOf(item)) : '') + '</small></span></button>';
    }).join('') + '</div>';
  }

  function renderDetail() {
    if (!state.active) return '';
    const item = state.active;
    const image = poster(item.poster_path || item.posterUrl);
    const date = item.release_date || item.first_air_date || '';
    const rating = Number(item.vote_average);
    const watchUrl = 'https://www.justwatch.com/us/search?q=' + encodeURIComponent(titleOf(item));
    return '<section class="hso-movie-detail" role="dialog" aria-modal="true" aria-label="' +
      esc(titleOf(item)) + ' details"><div class="hso-movie-detail-card">' +
      '<button class="hso-movie-close" type="button" data-movie-close aria-label="Close"><img class="hso-frutiger-close-icon" src="/assets/web/frutiger_aero_icons/Sign006.ico" alt="" aria-hidden="true"><span class="hso-close-fallback">×</span></button>' +
      '<div class="hso-movie-detail-hero">' + (image ? '<img src="' + esc(image) + '" alt="">' :
        '<div class="hso-movie-poster"></div>') +
      '<div class="hso-movie-detail-copy"><span class="hso-music-eyebrow">' +
      esc(item.media_type === 'tv' ? 'TV Series' : 'Movie') + '</span><h2>' + esc(titleOf(item)) + '</h2>' +
      '<p>' + esc([date, Number.isFinite(rating) && rating > 0 ? '★ ' + rating.toFixed(1) + '/10' : ''].filter(Boolean).join(' · ')) +
      '</p><p>' + esc(item.overview || item.description || 'No overview is available for this title.') + '</p>' +
      '<div class="hso-music-detail-actions"><a class="hso-media-button primary" href="' + esc(watchUrl) +
      '" target="_blank" rel="noopener noreferrer">Find where to watch</a>' +
      (item.id ? (/^tt\d{7,10}$/.test(String(item.id))
        ? '<a class="hso-media-button" href="https://www.imdb.com/title/' + encodeURIComponent(String(item.id)) + '/" target="_blank" rel="noopener noreferrer">More details</a>'
        : '<a class="hso-media-button" href="https://www.themoviedb.org/' +
          (item.media_type === 'tv' ? 'tv/' : 'movie/') + encodeURIComponent(String(item.id)) +
          '" target="_blank" rel="noopener noreferrer">More details</a>') : '') +
      '</div><p class="hso-movie-platform-note">HSoCrack provides discovery and title information here. Playback uses the streaming services you subscribe to; this page does not proxy third-party video streams.</p></div></div></div></section>';
  }

  function render() {
    root.innerHTML = '<section class="hso-movies-shell">' +
      '<form class="hso-movies-search" id="hso-movie-search" role="search">' +
      '<input type="search" name="q" maxlength="180" value="' + esc(state.query) +
      '" placeholder="Search movies and TV series…" aria-label="Search movies and TV series" autocomplete="off" required>' +
      '<button class="hso-media-button primary" type="submit">Search</button></form>' +
      '<p class="hso-status-line" role="status" aria-live="polite">' +
      (state.loading ? 'Searching Mus-API…' : esc(state.error)) + '</p>' +
      renderGrid() + renderDetail() + '</section>';
  }

  async function search(query = state.query) {
    const clean = String(query || '').trim().slice(0, 180);
    state.query = clean;
    state.active = null;
    state.error = '';
    if (clean.length < 2) {
      state.results = [];
      state.loading = false;
      render();
      return;
    }
    state.loading = true;
    render();
    try {
      const response = await fetch('/api/movies/search?q=' + encodeURIComponent(clean), {
        headers: { accept: 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        signal: AbortSignal.timeout(9000),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || payload.ok === false) throw new Error(payload.error || 'MOVIE_SEARCH_FAILED');
      const rows = Array.isArray(payload.results) ? payload.results :
        Array.isArray(payload.items) ? payload.items : Array.isArray(payload) ? payload : [];
      state.results = rows.slice(0, 40);
    } catch (error) {
      state.results = [];
      state.error = error?.name === 'TimeoutError'
        ? 'The movie catalogue timed out. Try again.'
        : 'The movie catalogue is temporarily unavailable.';
    } finally {
      state.loading = false;
      render();
    }
  }

  root.addEventListener('submit', (event) => {
    if (event.target?.id !== 'hso-movie-search') return;
    event.preventDefault();
    void search(new FormData(event.target).get('q'));
  });

  root.addEventListener('click', (event) => {
    const retry = event.target?.closest?.('[data-movie-retry]');
    if (retry) { void search(); return; }
    if (event.target?.closest?.('[data-movie-close]')) {
      state.active = null;
      render();
      return;
    }
    const button = event.target?.closest?.('[data-movie-index]');
    if (!button) return;
    state.active = state.results[Number(button.dataset.movieIndex)] || null;
    render();
  });

  window.HSoMovies = Object.freeze({
    activate() { if (!state.results.length && !state.loading && state.query.length >= 2) void search(); },
    search,
  });
  render();
}