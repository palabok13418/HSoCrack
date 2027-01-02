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
      } else if (name === 'spotify') {
        connect.href = '#';
        connect.hidden = false;
        connect.removeAttribute('aria-disabled');
        connect.textContent = connected ? 'Reconnect Spotify Library' : 'Connect Spotify Library';
      } else if (configured) {
        const rawApiOrigin = String(window.HSO_API_ORIGIN || window.location.origin);
        const apiOrigin = rawApiOrigin.endsWith('/') ? rawApiOrigin.slice(0, -1) : rawApiOrigin;
        connect.href = apiOrigin + '/auth/music/' + name + '/start';
        connect.hidden = false;
        connect.removeAttribute('aria-disabled');
        connect.textContent = connected ? 'Reconnect' : 'Connect YouTube Music';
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
      ? 'Library connected' + (spotify.accountName ? ' as ' + escapeText(spotify.accountName) : '') + ' · read-only'
      : spotifyConfigured ? 'Not connected · library and recommendations only' : 'Session connection unavailable',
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
      : appleSaved ? 'Connected · HSoCrack protected playback is available in this browser'
        : apple.configured ? 'Not connected' : 'Apple Music sign-in is temporarily unavailable',
    appleAuthorized || appleSaved ? 'connected' : apple.configured ? 'info' : 'warning');
  }

  function openProviderSessionInput({ provider, title, detail, label, placeholder, endpoint, bodyKey }) {
    const overlay = document.createElement('div');
    overlay.className = 'hso-provider-auth-overlay';
    overlay.innerHTML =
      '<section class="hso-provider-auth-dialog" role="dialog" aria-modal="true">' +
      '<div class="hso-provider-auth-topline"><span>HSoCrack · Private account session</span><button type="button" class="hso-provider-auth-close" aria-label="Close">×</button></div>' +
      '<h2>' + title + '</h2><p>' + detail + '</p>' +
      '<label class="hso-provider-session-label">' + label + '<textarea class="hso-provider-session-value" rows="4" maxlength="24000" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="' + placeholder + '"></textarea></label>' +
      '<p class="hso-provider-auth-privacy">' + (provider === 'spotify'
        ? 'This is a sensitive active session credential. HSoCrack validates it server-side, stores it encrypted, and never displays it again. It is only used to read your Spotify library and recommendations. Never share it with anyone.'
        : 'This session belongs to your account. HSoCrack stores it encrypted and never displays it again. Do not paste your provider password.') + '</p>' +
      '<div class="hso-provider-auth-actions"><button type="button" class="hso-media-button primary" data-session-save>Save connection</button><button type="button" class="hso-media-button" data-session-cancel>Cancel</button></div>' +
      '<p class="hso-provider-session-error" role="status" aria-live="polite"></p></section>';
    const close = () => {
      overlay.remove();
      document.removeEventListener('keydown', onKeyDown);
    };
    const onKeyDown = (event) => { if (event.key === 'Escape') close(); };
    overlay.addEventListener('click', async (event) => {
      if (event.target === overlay || event.target.closest('[data-session-cancel], .hso-provider-auth-close')) {
        close();
        return;
      }
      if (!event.target.closest('[data-session-save]')) return;
      const button = overlay.querySelector('[data-session-save]');
      const error = overlay.querySelector('.hso-provider-session-error');
      const value = String(overlay.querySelector('.hso-provider-session-value')?.value || '').trim();
      if (!value) {
        error.textContent = 'Paste your own ' + provider + ' session value to continue.';
        return;
      }
      button.disabled = true;
      error.textContent = 'Saving your encrypted account connection…';
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ [bodyKey]: value }),
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload.ok) throw new Error(payload.error || 'CONNECTION_SAVE_FAILED');
        close();
        setStatus(provider, 'Connected to your account', 'connected');
        window.dispatchEvent(new CustomEvent('hso:music-connections-changed', {
          detail: { provider, connected: true },
        }));
        await refresh();
      } catch (saveError) {
        error.textContent = String(saveError?.message || 'The account session could not be saved.');
        button.disabled = false;
      }
    });
    document.addEventListener('keydown', onKeyDown);
    document.body.appendChild(overlay);
    overlay.querySelector('.hso-provider-session-value')?.focus();
  }

  async function connectAppleMusic() {
    openProviderSessionInput({
      provider: 'apple',
      title: 'Connect Apple Music',
      detail: 'Paste the media-user-token cookie value from your own signed-in music.apple.com session. HSoCrack uses it to resolve your catalogue and requests protected playback licences for the browser CDM.',
      label: 'Apple Music media-user-token',
      placeholder: 'Paste the media-user-token value',
      endpoint: '/api/music/apple/connection',
      bodyKey: 'musicUserToken',
    });
  }

  async function connectYouTubeMusicSession() {
    openProviderSessionInput({
      provider: 'youtube',
      title: 'Connect YouTube Music',
      detail: 'Paste the Cookie header from your own signed-in music.youtube.com session. HSoCrack uses it for YouTube Music search and track matching. Playback uses the configured BitChord add-ons first, then the official YouTube player as a fallback.',
      label: 'YouTube Music session cookies',
      placeholder: 'SAPISID=…; __Secure-3PAPISID=…; …',
      endpoint: '/api/music/youtube/session',
      bodyKey: 'cookieHeader',
    });
  }

  function connectSpotifySession() {
    openProviderSessionInput({
      provider: 'spotify',
      title: 'Connect Spotify Library',
      detail: 'Paste only the sp_dc value from your own signed-in Spotify session. HSoCrack validates it on the server and uses it only to read your saved songs, albums, playlists, and personalized top-track recommendations. Spotify will never be used for playback or to change your Spotify account.',
      label: 'Spotify sp_dc session cookie',
      placeholder: 'Paste the sp_dc value only — never your password',
      endpoint: '/api/music/spotify/connection',
      bodyKey: 'spDc',
    });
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
        apple: { title: 'Connect Apple Music', detail: 'Link your own Apple Music browser session. Your Apple Account password is never requested by HSoCrack.', action: 'Continue to Apple Music' },
        spotify: { title: 'Connect Spotify Library', detail: 'Connect using your own sp_dc session cookie. It is used only for your saved music and personalized recommendations; Spotify playback and account changes are disabled.', action: 'Enter sp_dc value' },
        youtube: { title: 'Connect YouTube Music', detail: 'Link the session from your own signed-in YouTube Music browser. Your Google password is never requested by HSoCrack.', action: 'Continue to YouTube Music' },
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
          } else if (provider === 'spotify') {
            void connectSpotifySession();
          } else if (provider === 'youtube') {
            void connectYouTubeMusicSession();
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
