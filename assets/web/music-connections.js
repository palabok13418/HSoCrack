const panel = document.getElementById('account-panel-connections');

if (panel) {
  const APPLE_AUTH_KEY = 'hsocrack:apple-music-authorized:v1';
  let musicKitPromise = null;

  const byId = (name) => panel.querySelector('[data-provider-status="' + name + '"]');
  const escapeText = (value) => String(value || '').slice(0, 120);

  function setStatus(name, message, state = 'info') {
    const node = byId(name);
    if (!node) return;
    node.textContent = message;
    node.dataset.state = state;
  }

  function setButtons(name, { connected = false, configured = true, blocked = false } = {}) {
    const connect = panel.querySelector('[data-provider-connect="' + name + '"]');
    const disconnect = panel.querySelector('[data-provider-disconnect="' + name + '"]');
    const blockedUntilYouTube = blocked;
    if (connect) {
      connect.dataset.providerBlocked = String(blockedUntilYouTube);
      if (name === 'apple') {
        connect.disabled = !configured || blockedUntilYouTube;
        connect.textContent = blockedUntilYouTube
          ? 'Link YouTube Music first'
          : connected ? 'Reconnect' : configured ? 'Connect Apple Music' : 'Setup required';
      } else if (blockedUntilYouTube) {
        connect.hidden = false;
        connect.removeAttribute('href');
        connect.setAttribute('aria-disabled', 'true');
        connect.textContent = 'Link YouTube Music first';
      } else if (configured) {
        const rawApiOrigin = String(window.HSO_API_ORIGIN || window.location.origin);
        const apiOrigin = rawApiOrigin.endsWith('/') ? rawApiOrigin.slice(0, -1) : rawApiOrigin;
        connect.href = apiOrigin + '/auth/music/' + name + '/start';
        connect.hidden = false;
        connect.removeAttribute('aria-disabled');
        connect.textContent = connected ? 'Reconnect' : 'Connect';
      } else {
        connect.hidden = false;
        connect.setAttribute('aria-disabled', 'true');
        connect.textContent = 'Setup required';
        connect.removeAttribute('href');
      }
    }
    if (disconnect) disconnect.hidden = !connected;
  }

  async function loadMusicKit() {
    if (window.MusicKit) return window.MusicKit;
    if (!musicKitPromise) {
      musicKitPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://js-cdn.music.apple.com/musickit/v1/musickit.js';
        script.async = true;
        script.onload = () => window.MusicKit ? resolve(window.MusicKit) : reject(new Error('MUSICKIT_UNAVAILABLE'));
        script.onerror = () => reject(new Error('MUSICKIT_LOAD_FAILED'));
        document.head.appendChild(script);
      }).catch((error) => {
        musicKitPromise = null;
        throw error;
      });
    }
    return musicKitPromise;
  }

  async function refresh() {
    let payload;
    try {
      const response = await fetch('/api/music/connections', {
        credentials: 'same-origin',
        headers: { accept: 'application/json' },
        cache: 'no-store',
      });
      payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'CONNECTION_STATUS_UNAVAILABLE');
    } catch {
      for (const name of ['youtube', 'spotify', 'apple']) {
        setStatus(name, 'Connection status unavailable', 'error');
      }
      return;
    }

    const youtubeInfo = payload.providers?.youtube || {};
    const youtubeConnected = Boolean(youtubeInfo.connected);
    setButtons('youtube', {
      connected: youtubeConnected,
      configured: Boolean(youtubeInfo.configured),
    });
    setStatus('youtube', youtubeConnected
      ? 'Connected' + (youtubeInfo.accountName ? ' as ' + escapeText(youtubeInfo.accountName) : '')
      : youtubeInfo.configured ? 'Not connected' : 'OAuth app credentials are not configured on the server',
    youtubeConnected ? 'connected' : youtubeInfo.configured ? 'info' : 'warning');

    const spotify = payload.providers?.spotify || {};
    const spotifyConnected = Boolean(spotify.connected);
    const spotifyConfigured = Boolean(spotify.configured);
    setButtons('spotify', {
      connected: spotifyConnected,
      configured: spotifyConfigured,
      blocked: !youtubeConnected,
    });
    setStatus('spotify', spotifyConnected
      ? 'Connected' + (spotify.accountName ? ' as ' + escapeText(spotify.accountName) : '')
      : !youtubeConnected ? 'Link YouTube Music first to add Spotify'
        : spotifyConfigured ? 'Not connected' : 'OAuth app credentials are not configured on the server',
    spotifyConnected ? 'connected' : !youtubeConnected ? 'warning' : spotifyConfigured ? 'info' : 'warning');

    const apple = payload.providers?.apple || {};
    let appleConnected = localStorage.getItem(APPLE_AUTH_KEY) === 'true';
    if (appleConnected && window.MusicKit) {
      try { appleConnected = Boolean(window.MusicKit.getInstance().isAuthorized); } catch {}
      if (!appleConnected) localStorage.removeItem(APPLE_AUTH_KEY);
    }
    setButtons('apple', {
      connected: appleConnected,
      configured: Boolean(apple.configured),
      blocked: !youtubeConnected,
    });
    setStatus('apple', appleConnected
      ? 'Authorized in this browser'
      : !youtubeConnected ? 'Link YouTube Music first to add Apple Music'
        : apple.configured ? 'Not connected' : 'Apple Music developer credentials are not configured on the server',
    appleConnected ? 'connected' : !youtubeConnected ? 'warning' : apple.configured ? 'info' : 'warning');
  }

  async function connectAppleMusic() {
    const button = panel.querySelector('[data-provider-connect="apple"]');
    if (button) button.disabled = true;
    setStatus('apple', 'Preparing secure Apple Music authorization…');
    try {
      const response = await fetch('/api/music/apple/developer-token', {
        credentials: 'same-origin',
        headers: { accept: 'application/json' },
        cache: 'no-store',
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.developerToken) throw new Error(payload.error || 'APPLE_MUSIC_NOT_CONFIGURED');
      const MusicKit = await loadMusicKit();
      MusicKit.configure({
        developerToken: payload.developerToken,
        app: { name: 'HSoCrack', build: '1.0.0' },
        storefrontId: 'us',
        suppressErrorDialog: false,
      });
      const music = MusicKit.getInstance();
      await music.authorize();
      if (!music.isAuthorized) throw new Error('APPLE_MUSIC_AUTHORIZATION_NOT_CONFIRMED');
      localStorage.setItem(APPLE_AUTH_KEY, 'true');
      setStatus('apple', 'Authorized in this browser', 'connected');
      setButtons('apple', { connected: true, configured: true });
      window.dispatchEvent(new CustomEvent('hso:music-connections-changed', {
        detail: { provider: 'apple', connected: true },
      }));
    } catch (error) {
      const message = String(error?.message || '');
      setStatus('apple', message.includes('YOUTUBE_PRIMARY_REQUIRED')
        ? 'Link YouTube Music first to add Apple Music.'
        : message.includes('NOT_CONFIGURED')
          ? 'Apple Music developer credentials are not configured on the server'
          : 'Apple Music authorization was not completed. You can try again.',
      message.includes('YOUTUBE_PRIMARY_REQUIRED') ? 'warning' : 'error');
    } finally {
      if (button) button.disabled = false;
    }
  }

  async function disconnect(name) {
    if (name === 'apple') {
      try {
        if (window.MusicKit) await window.MusicKit.getInstance().unauthorize();
      } catch {}
      localStorage.removeItem(APPLE_AUTH_KEY);
      setStatus('apple', 'Disconnected in this browser', 'info');
      setButtons('apple', { connected: false, configured: true });
      window.dispatchEvent(new CustomEvent('hso:music-connections-changed', {
        detail: { provider: 'apple', connected: false },
      }));
      return;
    }
    const button = panel.querySelector('[data-provider-disconnect="' + name + '"]');
    if (button) button.disabled = true;
    try {
      const response = await fetch('/api/music/connections/' + encodeURIComponent(name), {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: { accept: 'application/json' },
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'DISCONNECT_FAILED');
      window.dispatchEvent(new CustomEvent('hso:music-connections-changed', {
        detail: { provider: name, connected: false },
      }));
      await refresh();
    } catch {
      setStatus(name, 'Could not disconnect this provider. Try again.', 'error');
    } finally {
      if (button) button.disabled = false;
    }
  }

  panel.addEventListener('click', (event) => {
    const blockedConnect = event.target?.closest?.('[data-provider-connect][data-provider-blocked="true"]');
    if (blockedConnect) {
      event.preventDefault();
      setStatus(blockedConnect.dataset.providerConnect, 'YouTube Music is the required primary source. Link it before adding optional providers.', 'warning');
      return;
    }
    const connect = event.target?.closest?.('[data-provider-connect="apple"]');
    if (connect) {
      event.preventDefault();
      void connectAppleMusic();
      return;
    }
    const disconnectButton = event.target?.closest?.('[data-provider-disconnect]');
    if (disconnectButton) {
      event.preventDefault();
      void disconnect(disconnectButton.dataset.providerDisconnect);
    }
  });

  const query = new URLSearchParams(window.location.search);
  const connectionResult = query.get('music_connection');
  const connectionProvider = query.get('provider');
  if (connectionResult && ['spotify', 'youtube'].includes(connectionProvider)) {
    if (connectionResult === 'connected') {
      setStatus(connectionProvider, 'Connected successfully. Refreshing provider details…', 'connected');
    } else if (connectionResult === 'cancelled') {
      setStatus(connectionProvider, 'Authorization was cancelled.', 'warning');
    } else if (connectionResult === 'primary_required') {
      setStatus(connectionProvider, 'Link YouTube Music first to add Spotify as an optional source.', 'warning');
    } else {
      setStatus(connectionProvider, 'Could not complete authorization. Check the provider app configuration and try again.', 'error');
    }
    query.delete('music_connection');
    query.delete('provider');
    const next = window.location.pathname + (query.toString() ? '?' + query.toString() : '') + window.location.hash;
    window.history.replaceState({}, '', next);
  }

  void refresh();
  window.HSoMusicConnections = Object.freeze({ refresh, loadMusicKit });
}
