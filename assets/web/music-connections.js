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

  function setButtons(name, { connected = false, configured = true } = {}) {
    const connect = panel.querySelector('[data-provider-connect="' + name + '"]');
    const disconnect = panel.querySelector('[data-provider-disconnect="' + name + '"]');
    if (connect) {
      if (name === 'apple') {
        connect.disabled = !configured;
        connect.textContent = connected ? 'Reconnect' : configured ? 'Connect Apple Music' : 'Unavailable';
      } else if (configured) {
        const rawApiOrigin = String(window.HSO_API_ORIGIN || window.location.origin);
        const apiOrigin = rawApiOrigin.endsWith('/') ? rawApiOrigin.slice(0, -1) : rawApiOrigin;
        connect.href = apiOrigin + '/auth/music/' + name + '/start';
        connect.hidden = false;
        connect.removeAttribute('aria-disabled');
        connect.textContent = connected ? 'Reconnect' : name === 'youtube' ? 'Connect YouTube Music' : 'Connect Spotify';
      } else {
        connect.hidden = false;
        connect.setAttribute('aria-disabled', 'true');
        connect.textContent = 'Unavailable';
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
      : youtubeInfo.configured ? 'Not connected' : 'Sign-in is temporarily unavailable',
    youtubeConnected ? 'connected' : youtubeInfo.configured ? 'info' : 'warning');

    const spotify = payload.providers?.spotify || {};
    const spotifyConnected = Boolean(spotify.connected);
    const spotifyConfigured = Boolean(spotify.configured);
    setButtons('spotify', {
      connected: spotifyConnected,
      configured: spotifyConfigured,
    });
    setStatus('spotify', spotifyConnected
      ? 'Connected' + (spotify.accountName ? ' as ' + escapeText(spotify.accountName) : '')
      : spotifyConfigured ? 'Not connected' : 'Sign-in is temporarily unavailable',
    spotifyConnected ? 'connected' : spotifyConfigured ? 'info' : 'warning');

    const apple = payload.providers?.apple || {};
    let appleAuthorized = localStorage.getItem(APPLE_AUTH_KEY) === 'true';
    if (appleAuthorized && window.MusicKit) {
      try { appleAuthorized = Boolean(window.MusicKit.getInstance().isAuthorized); } catch {}
      if (!appleAuthorized) localStorage.removeItem(APPLE_AUTH_KEY);
    }
    const appleSaved = Boolean(apple.connected);
    setButtons('apple', {
      connected: appleSaved || appleAuthorized,
      configured: Boolean(apple.configured),
    });
    setStatus('apple', appleAuthorized
      ? 'Authorized in this browser · saved to your HSoCrack account'
      : appleSaved ? 'Connected to your HSoCrack account · authorize this browser to play'
        : apple.configured ? 'Not connected' : 'Apple Music sign-in is temporarily unavailable',
    appleAuthorized || appleSaved ? 'connected' : apple.configured ? 'info' : 'warning');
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
      const authorizationResult = await music.authorize();
      if (!music.isAuthorized) throw new Error('APPLE_MUSIC_AUTHORIZATION_NOT_CONFIRMED');
      const musicUserToken = String(authorizationResult || music.musicUserToken || '').trim();
      if (musicUserToken.length < 16 || musicUserToken.length > 4096) {
        throw new Error('APPLE_MUSIC_USER_TOKEN_UNAVAILABLE');
      }
      const saveResponse = await fetch('/api/music/apple/connection', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ musicUserToken }),
      });
      const saved = await saveResponse.json().catch(() => ({}));
      if (!saveResponse.ok || !saved.ok) throw new Error(saved.error || 'APPLE_MUSIC_ACCOUNT_SAVE_FAILED');
      localStorage.setItem(APPLE_AUTH_KEY, 'true');
      setStatus('apple', 'Authorized in this browser', 'connected');
      setButtons('apple', { connected: true, configured: true });
      window.dispatchEvent(new CustomEvent('hso:music-connections-changed', {
        detail: { provider: 'apple', connected: true },
      }));
    } catch (error) {
      const message = String(error?.message || '');
      setStatus('apple', message.includes('NOT_CONFIGURED')
        ? 'Apple Music sign-in is temporarily unavailable'
        : 'Apple Music authorization was not completed. You can try again.',
      'error');
    } finally {
      if (button) button.disabled = false;
    }
  }

  async function disconnect(name) {
    if (name === 'apple') {
      try {
        if (window.MusicKit) await window.MusicKit.getInstance().unauthorize();
      } catch {}
      try {
        const response = await fetch('/api/music/connections/apple', {
          method: 'DELETE',
          credentials: 'same-origin',
          headers: { accept: 'application/json' },
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload.ok) throw new Error(payload.error || 'DISCONNECT_FAILED');
      } catch {
        setStatus('apple', 'Could not remove the saved Apple Music connection. Try again.', 'error');
        return;
      }
      localStorage.removeItem(APPLE_AUTH_KEY);
      setStatus('apple', 'Disconnected from this HSoCrack account', 'info');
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
    const connect = event.target?.closest?.('[data-provider-connect]');
    if (connect) {
      event.preventDefault();
      const provider = connect.dataset.providerConnect;
      const copy = {
        apple: { title: 'Connect Apple Music', detail: 'Continue to Apple Music authorization. Your Apple Account password stays with Apple; HSoCrack never asks you to type it here.', action: 'Continue to Apple Music' },
        spotify: { title: 'Connect Spotify', detail: 'Continue to Spotify’s secure sign-in and approve the requested access. Your Spotify password stays with Spotify.', action: 'Continue to Spotify' },
        youtube: { title: 'Connect YouTube Music', detail: 'Continue to Google’s secure sign-in to authorize your YouTube account and playlists. Playback uses the official YouTube player where supported.', action: 'Continue to Google' },
      }[provider];
      if (!copy) return;
      const overlay = document.createElement('div');
      overlay.className = 'hso-provider-auth-overlay';
      overlay.innerHTML = '<section class="hso-provider-auth-dialog" role="dialog" aria-modal="true" aria-labelledby="hso-provider-auth-title">' +
        '<div class="hso-provider-auth-topline"><span>HSoCrack · Account connection</span><button type="button" class="hso-provider-auth-close" aria-label="Close">×</button></div>' +
        '<h2 id="hso-provider-auth-title">' + copy.title + '</h2>' +
        '<p>' + copy.detail + '</p>' +
        '<p class="hso-provider-auth-privacy">Provider authorization tokens are associated with your HSoCrack account and protected by its encrypted account store. Provider passwords are never stored here.</p>' +
        '<div class="hso-provider-auth-actions"><button type="button" class="hso-media-button primary" data-provider-auth-continue>' + copy.action + '</button>' +
        '<button type="button" class="hso-media-button" data-provider-auth-cancel>Cancel</button></div></section>';
      const close = () => {
        overlay.remove();
        document.removeEventListener('keydown', onKeyDown);
        connect.focus();
      };
      const onKeyDown = (keyEvent) => {
        if (keyEvent.key === 'Escape') close();
      };
      overlay.addEventListener('click', (clickEvent) => {
        if (clickEvent.target === overlay || clickEvent.target.closest('[data-provider-auth-cancel], .hso-provider-auth-close')) {
          close();
          return;
        }
        if (clickEvent.target.closest('[data-provider-auth-continue]')) {
          close();
          if (provider === 'apple') {
            void connectAppleMusic();
          } else if (connect.href && connect.getAttribute('aria-disabled') !== 'true') {
            window.location.assign(connect.href);
          } else {
            setStatus(provider, 'This provider is not configured yet. Try again after the HSoCrack server is configured.', 'warning');
          }
        }
      });
      document.addEventListener('keydown', onKeyDown);
      document.body.appendChild(overlay);
      overlay.querySelector('.hso-provider-auth-close')?.focus();
      return;
    }
    const disconnectButton = event.target?.closest('[data-provider-disconnect]');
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
    } else {
      setStatus(connectionProvider, 'Could not complete sign-in. Please try again.', 'error');
    }
    query.delete('music_connection');
    query.delete('provider');
    const next = window.location.pathname + (query.toString() ? '?' + query.toString() : '') + window.location.hash;
    window.history.replaceState({}, '', next);
  }

  void refresh();
  window.HSoMusicConnections = Object.freeze({ refresh, loadMusicKit });
}
