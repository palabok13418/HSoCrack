(() => {
  const root = document.getElementById('hso-music-page');
  if (!root) return;
  const content = root.querySelector('#hso-music-content');
  const STORAGE_KEY = 'hsocrack:music-desktop-player:v1';
  const PROVIDERS = {
    'apple-music': {
      label: 'Apple Music Rust',
      appUri: 'musics://music.apple.com/us/browse',
      installUrl: 'https://github.com/cheditx/apple-music-rust/releases/latest',
      detail: 'Apple Music sign-in, library, audio quality and playback stay inside Apple Music Rust.',
      note: 'Apple Music Rust registers music: and musics: link handlers. Choose it as the Windows default handler when prompted.'
    },
    mystify: {
      label: 'Mystify',
      appUri: 'spotify:user:spotify',
      installUrl: 'https://github.com/Angelydapeely56/Mystify/releases/latest',
      detail: 'Spotify sign-in, library and native playback stay inside Mystify.',
      note: 'Mystify supports Spotify content URIs. Set Mystify as the Windows default handler for spotify: links to send links there.'
    },
    lastwave: {
      label: 'LastWave',
      appUri: 'lastwave://open',
      installUrl: 'https://github.com/Clash-Projects/LastWave-Desktop/releases/latest',
      detail: 'YouTube Music sign-in, library and playback stay inside LastWave.',
      note: 'LastWave registers lastwave: on first launch. Its current public deep-link handler accepts Jam invites, not track/search URLs, so this opens the app and you search inside LastWave.'
    }
  };
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[ch]);

  function selectedProvider() {
    try {
      const value = localStorage.getItem(STORAGE_KEY);
      return Object.hasOwn(PROVIDERS, value) ? value : 'lastwave';
    } catch {
      return 'lastwave';
    }
  }

  let selected = selectedProvider();
  const statusNode = () => root.querySelector('#hso-desktop-player-status');

  function setStatus(message, isError = false) {
    const node = statusNode();
    if (!node) return;
    node.textContent = message;
    node.dataset.state = isError ? 'error' : 'info';
  }

  function setSelected(value) {
    if (!Object.hasOwn(PROVIDERS, value)) return;
    selected = value;
    try { localStorage.setItem(STORAGE_KEY, value); } catch {}
    root.querySelectorAll('[data-desktop-player-select]').forEach((button) => {
      const active = button.dataset.desktopPlayerSelect === selected;
      button.setAttribute('aria-pressed', String(active));
      button.textContent = active ? 'Selected player' : 'Use this player';
    });
    const homeSelect = root.querySelector('[data-hso-desktop-player]');
    if (homeSelect) homeSelect.value = selected;
    const audioSelect = document.querySelector('#account-panel-audio [data-audio-provider]');
    if (audioSelect) audioSelect.value = selected;
    window.dispatchEvent(new CustomEvent('hso:desktop-player-selected', { detail: { provider: selected } }));
    if (statusNode()) setStatus(PROVIDERS[selected].label + ' is your preferred desktop player.');
  }

  function currentTrackUri(provider) {
    const track = window.HSoMusic?.getCurrentTrack?.();
    if (!track || typeof track !== 'object') return '';
    if (provider === 'apple-music' && track.provider === 'apple' && typeof track.externalUrl === 'string') {
      try {
        const url = new URL(track.externalUrl);
        if (url.protocol === 'https:' && url.hostname === 'music.apple.com') {
          return 'musics://' + url.host + url.pathname + url.search;
        }
      } catch {}
    }
    if (provider === 'mystify' && track.provider === 'spotify' &&
        /^spotify:(?:track|album|artist|playlist|show|episode):[A-Za-z0-9]{10,40}$/.test(String(track.uri || ''))) {
      return track.uri;
    }
    return '';
  }

  function openSelectedPlayer(useCurrentTrack = false) {
    const provider = PROVIDERS[selected];
    const trackUri = useCurrentTrack ? currentTrackUri(selected) : '';
    const uri = trackUri || provider.appUri;
    if (useCurrentTrack && selected === 'lastwave') {
      setStatus('LastWave is opening. Its current link handler does not accept track URLs; search for this track inside LastWave.');
    } else if (useCurrentTrack && !trackUri) {
      setStatus('Opening ' + provider.label + '. The current track does not have a supported ' + provider.label + ' deep link.');
    } else {
      setStatus('Opening ' + provider.label + '. Sign in and control playback in its own application.');
    }
    window.location.href = uri;
  }

  function renderPlayerPage() {
    if (!content) return;
    root.querySelectorAll('[data-music-route]').forEach((button) => button.removeAttribute('aria-current'));
    const cards = Object.entries(PROVIDERS).map(([key, provider]) =>
      '<article class="hso-desktop-player-card" data-desktop-player-card="' + key + '">' +
        '<div class="hso-desktop-player-card-top"><span class="hso-desktop-player-mark" aria-hidden="true">' +
          (key === 'apple-music' ? 'A' : key === 'mystify' ? 'M' : 'L') +
        '</span><span class="hso-desktop-player-current" data-desktop-current="' + key + '">' +
          (key === selected ? 'Preferred player' : 'Desktop player') + '</span></div>' +
        '<h2>' + esc(provider.label) + '</h2><p>' + esc(provider.detail) + '</p>' +
        '<div class="hso-desktop-player-actions">' +
          '<a class="hso-media-button primary" href="' + esc(provider.appUri) + '" data-provider-launch="' + key + '">Open ' + esc(provider.label) + '</a>' +
          '<button class="hso-media-button" type="button" data-desktop-player-select="' + key + '" aria-pressed="' + String(key === selected) + '">' +
            (key === selected ? 'Selected player' : 'Use this player') +
          '</button>' +
          '<a class="hso-desktop-player-install" href="' + esc(provider.installUrl) + '" target="_blank" rel="noopener noreferrer">Get the app</a>' +
        '</div><small>' + esc(provider.note) + '</small></article>'
    ).join('');
    content.innerHTML =
      '<section class="hso-desktop-player-page">' +
        '<div class="hso-desktop-player-heading"><span class="hso-music-eyebrow">Native player wrappers</span>' +
          '<h1>Your music apps</h1><p>HSoCrack is the private launcher and control surface. Each original application handles its own provider sign-in, account session, library and audio playback. Provider passwords and playback tokens are not entered into HSoCrack.</p>' +
          '<div class="hso-desktop-player-primary-actions"><button class="hso-media-button primary" type="button" data-desktop-open-current>Open selected player</button>' +
          '<button class="hso-media-button" type="button" data-desktop-open-track>Open current track in selected player</button></div>' +
        '</div>' +
        '<div class="hso-desktop-player-grid">' + cards + '</div>' +
        '<p id="hso-desktop-player-status" class="hso-status-line" role="status" aria-live="polite">' +
          esc(PROVIDERS[selected].label + ' is your preferred desktop player.') +
        '</p>' +
      '</section>';
    const nav = root.querySelector('[data-hso-desktop-nav]');
    if (nav) nav.setAttribute('aria-current', 'page');
    const homeSelect = root.querySelector('[data-hso-desktop-player]');
    if (homeSelect) homeSelect.value = selected;
  }

  function addNavigation() {
    const sidebar = root.querySelector('.hso-music-sidebar');
    if (!sidebar || sidebar.querySelector('[data-hso-desktop-nav]')) return;
    const group = document.createElement('ul');
    group.className = 'hso-music-nav-group hso-desktop-nav-group';
    group.innerHTML = '<li class="hso-music-nav-label">Your players</li>' +
      '<li><button class="hso-music-nav-item" type="button" data-hso-desktop-nav aria-label="Open desktop music players">' +
        '<span class="hso-music-nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/></svg></span><span>Desktop players</span>' +
      '</button></li>';
    sidebar.appendChild(group);
  }

  const style = document.createElement('style');
  style.textContent = [
    '.hso-native-player-bar{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;width:100%;min-height:76px;padding:12px 18px;border:1px solid var(--hso-theme-border,rgba(235,244,255,.16));border-radius:18px;background:linear-gradient(135deg,rgba(255,255,255,.1),rgba(255,255,255,.035));backdrop-filter:blur(20px) saturate(150%);-webkit-backdrop-filter:blur(20px) saturate(150%);color:var(--hso-theme-muted,rgba(228,239,252,.7));font-size:12px}',
    '.hso-desktop-player-page{display:grid;gap:20px}',
    '.hso-desktop-player-heading{padding:clamp(22px,3vw,34px);border:1px solid rgba(236,246,255,.18);border-radius:24px;background:linear-gradient(140deg,rgba(255,255,255,.12),rgba(255,255,255,.035));box-shadow:0 18px 46px rgba(0,0,0,.15),inset 1px 1px 1px rgba(255,255,255,.16)}',
    '.hso-desktop-player-heading h1{margin:0;color:var(--hso-theme-text,#fff);font-size:clamp(28px,3.8vw,42px);letter-spacing:-.055em}',
    '.hso-desktop-player-heading p{max-width:800px;margin:10px 0 17px;color:var(--hso-theme-muted,rgba(228,239,252,.72));font-size:13px;line-height:1.65}',
    '.hso-desktop-player-primary-actions,.hso-desktop-player-actions{display:flex;flex-wrap:wrap;align-items:center;gap:9px}',
    '.hso-desktop-player-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}',
    '.hso-desktop-player-card{display:flex;flex-direction:column;align-items:flex-start;min-width:0;min-height:270px;padding:18px;border:1px solid var(--hso-theme-border,rgba(235,244,255,.16));border-radius:21px;background:linear-gradient(145deg,rgba(255,255,255,.105),rgba(255,255,255,.035) 62%,rgba(4,14,28,.14));backdrop-filter:blur(20px) saturate(150%);-webkit-backdrop-filter:blur(20px) saturate(150%);box-shadow:0 14px 36px rgba(0,0,0,.12),inset 1px 1px 1px rgba(255,255,255,.14)}',
    '.hso-desktop-player-card-top{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%}',
    '.hso-desktop-player-mark{display:grid;place-items:center;width:34px;height:34px;border-radius:11px;background:rgba(255,255,255,.12);color:var(--hso-theme-text,#fff);font-size:16px;font-weight:800}',
    '.hso-desktop-player-current{color:var(--hso-theme-muted,rgba(228,239,252,.55));font-size:10px;font-weight:700;letter-spacing:.06em;text-transform:uppercase}',
    '.hso-desktop-player-card h2{margin:16px 0 7px;color:var(--hso-theme-text,#fff);font-size:18px;letter-spacing:-.03em}',
    '.hso-desktop-player-card p{margin:0 0 17px;color:var(--hso-theme-muted,rgba(228,239,252,.7));font-size:12px;line-height:1.55}',
    '.hso-desktop-player-actions{margin-top:auto}',
    '.hso-desktop-player-actions .hso-media-button{min-height:36px}',
    '.hso-desktop-player-install{color:var(--hso-theme-muted,rgba(228,239,252,.72));font-size:11px;text-decoration:underline;text-underline-offset:3px}',
    '.hso-desktop-player-card small{display:block;margin-top:14px;color:var(--hso-theme-muted,rgba(228,239,252,.58));font-size:10px;line-height:1.55}',
    '@media(max-width:900px){.hso-desktop-player-grid{grid-template-columns:1fr}.hso-desktop-player-card{min-height:0}}'
  ].join('');
  document.head.appendChild(style);

  addNavigation();
  root.addEventListener('submit', (event) => {
    if (!event.target?.matches('[data-music-search]')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    setStatus('Search for music inside ' + PROVIDERS[selected].label + '. Provider search and playback are handled by the native app.');
    openSelectedPlayer(false);
  }, true);

  root.addEventListener('click', (event) => {
    const target = event.target?.closest?.('button, a');
    if (!target) return;
    if (target.matches('[data-hso-desktop-nav]')) {
      event.preventDefault();
      renderPlayerPage();
      return;
    }
    if (target.matches('[data-desktop-player-select]')) {
      event.preventDefault();
      setSelected(target.dataset.desktopPlayerSelect);
      root.querySelectorAll('[data-desktop-current]').forEach((node) => {
        node.textContent = node.dataset.desktopCurrent === selected ? 'Preferred player' : 'Desktop player';
      });
      return;
    }
    if (target.matches('[data-desktop-open-current]')) {
      event.preventDefault();
      openSelectedPlayer(false);
      return;
    }
    if (target.matches('[data-desktop-open-track]')) {
      event.preventDefault();
      openSelectedPlayer(true);
      return;
    }
    if (target.matches('[data-music-route]')) {
      const nav = root.querySelector('[data-hso-desktop-nav]');
      if (nav) nav.removeAttribute('aria-current');
    }
    if (target.matches('[data-hso-open-desktop-players]')) {
      event.preventDefault();
      renderPlayerPage();
    }
  });

  root.addEventListener('change', (event) => {
    if (event.target?.matches('[data-hso-desktop-player]')) setSelected(event.target.value);
  });

  document.addEventListener('change', (event) => {
    if (event.target?.matches('#account-panel-audio [data-audio-provider]')) setSelected(event.target.value);
  });

  window.addEventListener('hso:desktop-player-selected', (event) => {
    if (event.detail?.provider && Object.hasOwn(PROVIDERS, event.detail.provider)) {
      selected = event.detail.provider;
      try { localStorage.setItem(STORAGE_KEY, selected); } catch {}
      const homeSelect = root.querySelector('[data-hso-desktop-player]');
      if (homeSelect) homeSelect.value = selected;
    }
  });
  window.addEventListener('hso:music-show-desktop-players', renderPlayerPage);
})();
