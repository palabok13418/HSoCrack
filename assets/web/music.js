const root = document.getElementById('hso-music-page');
if (root) {
  let content = null;
  let mini = null;
  let expanded = null;
  let statusRoot = null;
  const STORAGE_KEY = 'hsocrack:music-library:v1';
  const QUALITY_ASSETS = {
    lossless: '/assets/web/lossless.svg',
    'hi-res-lossless': '/assets/web/hi-res_lossless.svg',
    'dolby-atmos': '/assets/web/dolby_atmos.svg',
  };
  const state = {
    route: 'home',
    query: '',
    currentTrack: null,
    queue: [],
    queueIndex: -1,
    isPlaying: false,
    shuffle: false,
    repeat: 'off',
    collection: null,
    artist: null,
    library: readLibrary(),
    algorithm: 'youtube-music',
    playerMenuOpen: false,
    status: '',
    seek: 0,
    menuTrackId: '',
    editingPlaylist: false,
    expanded: false,
    settings: { quality: 'high-quality' },
    providerPlaylists: [],
    providerRecentlyPlayed: [],
    providerRecommendations: [],
    providerLibraryTracks: [],
    providerLibraryAlbums: [],
    providerLibraryArtists: [],
    appleLibraryLoaded: false,
    providerConnections: {},
    providerLoaded: {},
    providerLoading: false,
    lyricsResult: null,
    lyricsLoading: false,
    lyricsOpen: false,
    lyricsStatus: '',
    lyricsLastActive: -1,
    lyricsProgressTimer: null,
    lyricsRequestSeq: 0,
    searchResults: [],
    searchLoading: false,
    spotifyPlayer: null,
    spotifyDeviceId: '',
    spotifySdkPromise: null,
    spotifyReadyPromise: null,
    spotifyReadyResolve: null,
    youtubePlayer: null,
    youtubeApiPromise: null,
    youtubeProgressTimer: null,
  };

  function readLibrary() {
    try {
      const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return {
        tracks: Array.isArray(value.tracks) ? value.tracks : [],
        pins: Array.isArray(value.pins) ? value.pins : [],
        albums: Array.isArray(value.albums) ? value.albums : [],
        playlists: Array.isArray(value.playlists) ? value.playlists : [],
        recentlyPlayed: Array.isArray(value.recentlyPlayed) ? value.recentlyPlayed : [],
      };
    } catch {
      return { tracks: [], pins: [], albums: [], playlists: [], recentlyPlayed: [] };
    }
  }

  function persistLibrary() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.library)); } catch {}
  }

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[character]);
  }

  function imageUrl(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    try {
      const url = new URL(raw, location.href);
      if (url.protocol !== 'https:' && url.origin !== location.origin) return '';
      return url.href;
    } catch { return ''; }
  }

  function artistNames(track) {
    const values = Array.isArray(track?.featuredArtists)
      ? track.featuredArtists
      : Array.isArray(track?.artists) ? track.artists.slice(1) : [];
    return values.map((artist) => typeof artist === 'string' ? artist : artist?.name)
      .map((value) => String(value || '').trim()).filter(Boolean);
  }

  function featuredNames(track) {
    const names = artistNames(track);
    const title = String(track?.title || track?.name || '');
    const match = title.match(/\bfeat(?:uring)?\.?\s+(.+)$/i);
    if (match) {
      const parsed = match[1].replace(/[)\]]+\s*$/, '').trim();
      for (const value of parsed.split(/,|\s+&\s+|\s+and\s+/i).map((item) => item.trim()).filter(Boolean)) {
        if (!names.some((name) => name.toLowerCase() === value.toLowerCase())) names.push(value);
      }
    }
    return names;
  }

  function mainArtist(track) {
    const value = track?.artist || track?.mainArtist || track?.artists?.[0];
    return String(typeof value === 'object' ? value?.name : value || 'Unknown artist').trim();
  }

  function cleanAlbumTitle(track) {
    const name = String(track?.title || track?.name || 'Untitled track');
    return name.replace(/\s*[\[(]?\s*feat(?:uring)?\.?\s+[^)\]]+[\])]?/i, '').trim();
  }

  function artistButton(name, track, indexHint = -1) {
    const candidates = Array.isArray(track?.artists) ? track.artists : [];
    const artist = indexHint >= 0
      ? candidates[indexHint]
      : candidates.find((entry) => String(typeof entry === 'object' ? entry?.name : entry).toLowerCase() === String(name).toLowerCase());
    const id = typeof artist === 'object' ? String(artist?.id || '') : '';
    const provider = String(track?.provider || '');
    return '<button type="button" data-music-artist="' + esc(name) + '"' +
      (id ? ' data-music-artist-id="' + esc(id) + '"' : '') +
      (provider ? ' data-music-provider="' + esc(provider) + '"' : '') + '>' + esc(name) + '</button>';
  }

  function featureMarkup(track) {
    const names = featuredNames(track);
    if (!names.length) return '';
    return '<span class="hso-music-track-subtitle">Featuring ' + names.map((name) =>
      artistButton(name, track)
    ).join(', ') + '</span>';
  }

  function playlistArtistLine(track) {
    const names = [mainArtist(track), ...featuredNames(track)];
    const main = artistButton(names[0], track, 0);
    if (names.length === 1) return '<span class="hso-music-track-subtitle">' + main + '</span>';
    return '<span class="hso-music-track-subtitle">' + main + ' w/ ' + names.slice(1).map((name) =>
      artistButton(name, track)
    ).join(', ') + '</span>';
  }

  function toSeconds(value) {
    if (typeof value === 'string' && /^\d{1,3}:\d{2}(?::\d{2})?$/.test(value.trim())) {
      const parts = value.trim().split(':').map(Number);
      return parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1];
    }
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.max(0, Math.floor(parsed)) : 0;
  }

  function formatDuration(seconds) {
    const value = toSeconds(seconds);
    return Math.floor(value / 60) + ':' + String(value % 60).padStart(2, '0');
  }

  function totalDuration(tracks) {
    const seconds = (Array.isArray(tracks) ? tracks : []).reduce((sum, track) =>
      sum + toSeconds(track.durationSeconds ?? track.duration ?? track.length), 0);
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return hours ? hours + ' hr ' + minutes + ' min' : minutes + ' min';
  }

  function showStatus(message, isError = false) {
    state.status = String(message || '');
    if (statusRoot) {
      statusRoot.textContent = state.status;
      statusRoot.dataset.state = isError ? 'error' : 'info';
    }
  }

  function connectServices() {
    const trigger = document.getElementById('manage-account-trigger');
    trigger?.click();
    window.setTimeout(() => {
      document.querySelector('[data-account-tab="connections"]')?.click();
    }, 120);
  }

  async function apiJson(url, options = {}) {
    const response = await fetch(url, {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { accept: 'application/json', ...(options.headers || {}) },
      ...options,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload?.ok === false) {
      const error = new Error(payload?.error || 'MUSIC_PROVIDER_REQUEST_FAILED');
      error.status = response.status;
      throw error;
    }
    return payload;
  }

  function selectedProviderKey() {
    return state.algorithm === 'spotify' ? 'spotify'
      : state.algorithm === 'apple-music' ? 'apple' : 'youtube';
  }

  async function loadSpotifySdk() {
    if (window.Spotify) return window.Spotify;
    if (!state.spotifySdkPromise) {
      state.spotifySdkPromise = new Promise((resolve, reject) => {
        const previous = window.onSpotifyWebPlaybackSDKReady;
        window.onSpotifyWebPlaybackSDKReady = () => {
          try { previous?.(); } catch {}
          if (window.Spotify) resolve(window.Spotify);
          else reject(new Error('SPOTIFY_WEB_PLAYBACK_SDK_UNAVAILABLE'));
        };
        const script = document.createElement('script');
        script.src = 'https://sdk.scdn.co/spotify-player.js';
        script.async = true;
        script.onerror = () => reject(new Error('SPOTIFY_WEB_PLAYBACK_SDK_LOAD_FAILED'));
        document.head.appendChild(script);
      }).catch((error) => {
        state.spotifySdkPromise = null;
        throw error;
      });
    }
    return state.spotifySdkPromise;
  }

  async function initializeSpotifyPlayer() {
    if (state.spotifyPlayer && state.spotifyDeviceId) return state.spotifyPlayer;
    if (!state.spotifyReadyPromise) {
      state.spotifyReadyPromise = new Promise((resolve, reject) => {
        state.spotifyReadyResolve = resolve;
        window.setTimeout(() => {
          if (!state.spotifyDeviceId) reject(new Error('SPOTIFY_PLAYER_NOT_READY'));
        }, 16000);
      });
    }
    const Spotify = await loadSpotifySdk();
    if (!state.spotifyPlayer) {
      state.spotifyPlayer = new Spotify.Player({
        name: 'HSoCrack Music',
        volume: 0.8,
        getOAuthToken: async (callback) => {
          try {
            const payload = await apiJson('/api/music/spotify/token');
            callback(payload.accessToken);
          } catch {
            showStatus('Spotify needs to be reconnected. Open Account Center → Connections.', true);
          }
        },
      });
      state.spotifyPlayer.addListener('ready', ({ device_id: deviceId }) => {
        state.spotifyDeviceId = String(deviceId || '');
        state.spotifyReadyResolve?.(state.spotifyPlayer);
        state.spotifyReadyResolve = null;
        showStatus('Spotify player is ready in this browser.');
      });
      state.spotifyPlayer.addListener('not_ready', () => {
        state.spotifyDeviceId = '';
        showStatus('Spotify playback device went offline.', true);
      });
      state.spotifyPlayer.addListener('initialization_error', ({ message }) => showStatus('Spotify player could not initialize: ' + String(message || 'Unknown error'), true));
      state.spotifyPlayer.addListener('authentication_error', () => showStatus('Spotify authorization expired. Reconnect Spotify in Account Center.', true));
      state.spotifyPlayer.addListener('account_error', () => showStatus('Spotify Web Playback requires an eligible Premium account.', true));
      state.spotifyPlayer.addListener('playback_error', ({ message }) => showStatus('Spotify could not play this track: ' + String(message || 'Playback error'), true));
      state.spotifyPlayer.addListener('player_state_changed', (playerState) => {
        if (!playerState) return;
        state.isPlaying = !playerState.paused;
        state.seek = Math.max(0, Math.floor((Number(playerState.position) || 0) / 1000));
        const track = playerState.track_window?.current_track;
        if (track?.id) {
          const previousKey = String(state.currentTrack?.provider || '') + ':' +
            String(state.currentTrack?.id || state.currentTrack?.videoId || '');
          const mapped = {
            id: String(track.id),
            uri: String(track.uri || ''),
            provider: 'spotify',
            title: String(track.name || 'Untitled track'),
            artist: String(track.artists?.[0]?.name || 'Unknown artist'),
            artists: (track.artists || []).map((artist) => ({ name: String(artist.name || '') })),
            artworkUrl: String(track.album?.images?.[0]?.url || ''),
            durationSeconds: Math.max(0, Math.floor((Number(track.duration_ms) || 0) / 1000)),
            externalUrl: String(track.external_urls?.spotify || ''),
          };
          state.currentTrack = mapped;
          const nextKey = 'spotify:' + mapped.id;
          if (previousKey !== nextKey) {
            state.lyricsRequestSeq += 1;
            state.lyricsResult = null;
            state.lyricsStatus = '';
            state.lyricsLastActive = -1;
            if (state.lyricsOpen) void openLyrics();
          }
          state.queueIndex = Math.max(0, state.queue.findIndex((item) => String(item.id) === mapped.id));
        }
        updatePlayer();
        if (state.expanded) renderExpandedPlayer();
      });
      const connected = await state.spotifyPlayer.connect();
      if (!connected) throw new Error('SPOTIFY_PLAYER_CONNECTION_FAILED');
    }
    if (!state.spotifyDeviceId) await state.spotifyReadyPromise;
    return state.spotifyPlayer;
  }

  async function playSpotifyTrack(track) {
    stopYouTubePlayer();
    window.HSoApplePrivatePlayer?.stop?.();
    if (!track?.uri || !String(track.uri).startsWith('spotify:track:')) {
      showStatus('This playlist item cannot be played through Spotify Web Playback.', true);
      return;
    }
    try {
      const player = await initializeSpotifyPlayer();
      await player.activateElement?.();
      const token = await apiJson('/api/music/spotify/token');
      const queueUris = state.queue
        .filter((item) => item?.provider === 'spotify' && /^spotify:track:[A-Za-z0-9]{10,40}$/.test(String(item.uri || '')))
        .map((item) => String(item.uri))
        .slice(0, 100);
      const selectedUri = String(track.uri);
      const queue = queueUris.includes(selectedUri) ? queueUris : [selectedUri];
      const offset = Math.max(0, queue.indexOf(selectedUri));
      const response = await fetch('https://api.spotify.com/v1/me/player/play?device_id=' + encodeURIComponent(state.spotifyDeviceId), {
        method: 'PUT',
        headers: { Authorization: 'Bearer ' + token.accessToken, 'Content-Type': 'application/json' },
        body: JSON.stringify({ uris: queue, offset: { position: offset } }),
      });
      if (!response.ok && response.status !== 204) {
        if (response.status === 403) throw new Error('Spotify requires a Premium account for browser playback.');
        throw new Error('Spotify playback request failed (' + response.status + ').');
      }
      state.currentTrack = track;
      state.isPlaying = true;
      updatePlayer();
      if (state.expanded) renderExpandedPlayer();
      showStatus('Playing through Spotify.');
    } catch (error) {
      showStatus(String(error?.message || 'Spotify playback could not start.'), true);
    }
  }

  function musicKitResourceItems(response) {
    const candidates = [
      response?.data?.data,
      response?.data,
      response?.results?.data,
      response?.results,
      response,
    ];
    for (const candidate of candidates) {
      if (Array.isArray(candidate)) return candidate;
    }
    return [];
  }

  function musicKitSearchGroups(response) {
    const candidates = [
      response?.data?.results,
      response?.results,
      response?.data?.data?.results,
      response?.data?.data,
      response?.data,
      response,
    ];
    for (const candidate of candidates) {
      if (candidate && typeof candidate === 'object' &&
          (candidate.songs || candidate.albums || candidate.artists || candidate.playlists)) return candidate;
    }
    return {};
  }

  async function loadProviderData(force = false) {
    if (!force && state.providerLoaded.all && (state.route !== 'library' || state.appleLibraryLoaded)) return;
    if (state.providerLoading) return;
    state.providerLoading = true;
    state.providerPlaylists = [];
    state.providerRecentlyPlayed = [];
    state.providerRecommendations = [];
    state.providerLibraryTracks = [];
    state.providerLibraryAlbums = [];
    state.providerLibraryArtists = [];
    try {
      const status = await apiJson('/api/music/connections');
      const connected = status.providers || {};
      const appleConnected = Boolean(connected.apple?.connected);
      state.providerConnections = {
        ...connected,
        apple: { ...(connected.apple || {}), connected: appleConnected },
      };

      const playlistGroups = [];
      const selected = selectedProviderKey();
      const tasks = [];

      if (connected.spotify?.connected) {
        tasks.push((async () => {
          try {
            const [playlists, recent, top] = await Promise.all([
              apiJson('/api/music/spotify/playlists'),
              apiJson('/api/music/spotify/recently-played').catch(() => ({ tracks: [] })),
              apiJson('/api/music/spotify/top-tracks').catch(() => ({ tracks: [] })),
            ]);
            playlistGroups.push(...(Array.isArray(playlists.playlists) ? playlists.playlists : []));
            if (selected === 'spotify') {
              state.providerRecentlyPlayed = Array.isArray(recent.tracks) ? recent.tracks : [];
              state.providerRecommendations = Array.isArray(top.tracks) ? top.tracks : [];
              void initializeSpotifyPlayer().catch((error) =>
                showStatus(String(error?.message || 'Spotify player is unavailable.'), true));
            }
          } catch {
            showStatus('Spotify library could not be loaded. Reconnect Spotify if authorization expired.', true);
          }
        })());
      }

      if (connected.youtube?.connected) {
        tasks.push((async () => {
          try {
            const playlists = await apiJson('/api/music/youtube/playlists');
            playlistGroups.push(...(Array.isArray(playlists.playlists) ? playlists.playlists : []));
          } catch {
            showStatus('YouTube playlists could not be loaded. Reconnect YouTube if authorization expired.', true);
          }
        })());
      }

      if (appleConnected) {
        tasks.push((async () => {
          const loadApple = async (view) => {
            try {
              const payload = await apiJson('/api/music/apple/library?view=' + encodeURIComponent(view));
              return Array.isArray(payload.items) ? payload.items : [];
            } catch (error) {
              showStatus('Apple Music ' + view.replace('-', ' ') + ' could not be loaded: ' +
                String(error?.message || 'APPLE_MUSIC_LIBRARY_UNAVAILABLE'), true);
              return [];
            }
          };
          try {
            playlistGroups.push(...await loadApple('playlists'));
          } catch (error) {
            showStatus('Apple Music is linked, but its playlist library could not be read: ' +
              String(error?.message || 'APPLE_MUSIC_LIBRARY_UNAVAILABLE'), true);
          }
          if (selected !== 'apple' && state.route !== 'library') return;

          const [recent, rotation, recommendations, songs, albums, artists] = await Promise.all([
            loadApple('recent'),
            loadApple('heavy-rotation'),
            loadApple('recommendations'),
            loadApple('songs'),
            loadApple('albums'),
            loadApple('artists'),
          ]);
          state.providerRecentlyPlayed = recent.filter((item) => item.type === 'track');
          state.providerLibraryTracks = songs.filter((item) => item.type === 'track');
          state.providerLibraryAlbums = albums.filter((item) => item.type === 'album');
          state.providerLibraryArtists = artists.filter((item) => item.type === 'artist');
          const recommendationTracks = recommendations.filter((item) => item.type === 'track');
          state.providerRecommendations = recommendationTracks.length
            ? recommendations
            : rotation.length ? rotation : recommendations;
          if (!state.providerRecommendations.length && state.providerRecentlyPlayed.length) {
            state.providerRecommendations = state.providerRecentlyPlayed.slice(0, 12);
          }
          state.appleLibraryLoaded = true;
        })());
      } else {
        state.appleLibraryLoaded = true;
      }

      await Promise.all(tasks);
      state.providerPlaylists = playlistGroups;
      state.providerLoaded.all = true;
    } catch (error) {
      state.providerLoaded.all = false;
      showStatus(String(error?.message || 'Could not load connected music data.'), true);
    } finally {
      state.providerLoading = false;
      if (['home', 'new', 'library', 'playlists'].includes(state.route)) render();
    }
  }

  async function openProviderPlaylist(index) {
    const playlist = state.providerPlaylists[Number(index)];
    if (!playlist) return;
    try {
      if (playlist.provider === 'spotify') {
        const payload = await apiJson('/api/music/spotify/playlist?id=' + encodeURIComponent(playlist.id));
        renderCollection(payload.collection);
      } else if (playlist.provider === 'youtube') {
        const payload = await apiJson('/api/music/youtube/playlist?id=' + encodeURIComponent(playlist.id));
        renderCollection(payload.collection);
        showStatus('YouTube playlist loaded. Playback uses official YouTube embeds, not private Music CDN streams.');
      } else if (playlist.provider === 'apple') {
        const view = playlist.source === 'catalog' ? 'catalog-playlist' : 'playlist';
        const payload = await apiJson('/api/music/apple/library?view=' + view + '&id=' + encodeURIComponent(playlist.id));
        if (!payload.collection) throw new Error('APPLE_MUSIC_PLAYLIST_UNAVAILABLE');
        renderCollection(payload.collection);
      }
    } catch (error) {
      showStatus(String(error?.message || 'Could not load this playlist.'), true);
    }
  }

  function normalizeSearchResult(item) {
    return {
      ...item,
      id: String(item?.id || item?.videoId || ''),
      title: String(item?.title || item?.name || 'Untitled'),
      provider: String(item?.provider || ''),
      type: String(item?.type || 'track'),
    };
  }

  async function searchProvider(query = state.query) {
    const clean = String(query || '').trim().slice(0, 100);
    state.query = clean;
    state.searchResults = [];
    if (clean.length < 2) {
      state.searchLoading = false;
      render();
      return;
    }
    state.searchLoading = true;
    render();
    try {
      const connectionStatus = await apiJson('/api/music/connections');
      const connectedProviders = connectionStatus.providers || {};
      state.providerConnections = { ...state.providerConnections, ...connectedProviders };
      const provider = selectedProviderKey();
      let results = [];
      if (provider === 'spotify') {
        const payload = await apiJson('/api/music/spotify/search?q=' + encodeURIComponent(clean));
        results = Array.isArray(payload.results) ? payload.results : [];
      } else if (provider === 'youtube') {
        const payload = await apiJson('/api/music/youtube/search?q=' + encodeURIComponent(clean));
        results = Array.isArray(payload.results) ? payload.results : [];
      } else {
        const music = window.MusicKit?.getInstance?.();
        if (music?.isAuthorized) {
          const payload = await music.api.search(clean, {
            types: 'songs,albums,artists,playlists',
            limit: 20,
            offset: 0,
          });
          const rows = musicKitSearchGroups(payload);
          for (const item of rows.songs?.data || []) results.push({
            id: String(item.id), type: 'track', provider: 'apple',
            title: String(item.attributes?.name || 'Untitled track'),
            artist: String(item.attributes?.artistName || 'Unknown artist'),
            artworkUrl: String(item.attributes?.artwork?.url || '').replace('{w}', '600').replace('{h}', '600'),
            hasLyrics: item.attributes?.hasLyrics === true,
            durationSeconds: Math.max(0, Math.floor((Number(item.attributes?.durationInMillis) || 0) / 1000)),
            externalUrl: String(item.attributes?.url || ''),
          });
          for (const item of rows.albums?.data || []) results.push({
            id: String(item.id), type: 'album', provider: 'apple',
            title: String(item.attributes?.name || 'Album'),
            artist: String(item.attributes?.artistName || 'Unknown artist'),
            artworkUrl: String(item.attributes?.artwork?.url || '').replace('{w}', '600').replace('{h}', '600'),
            releaseDate: String(item.attributes?.releaseDate || ''),
            trackCount: Number(item.attributes?.trackCount) || 0,
            externalUrl: String(item.attributes?.url || ''),
          });
          for (const item of rows.artists?.data || []) results.push({
            id: String(item.id), type: 'artist', provider: 'apple',
            title: String(item.attributes?.name || 'Artist'),
            artist: String(item.attributes?.name || 'Artist'),
            externalUrl: String(item.attributes?.url || ''),
          });
          for (const item of rows.playlists?.data || []) results.push({
            id: String(item.id), type: 'playlist', provider: 'apple',
            title: String(item.attributes?.name || 'Playlist'),
            artist: String(item.attributes?.curatorName || 'Apple Music'),
            artworkUrl: String(item.attributes?.artwork?.url || '').replace('{w}', '600').replace('{h}', '600'),
            trackCount: Number(item.attributes?.trackCount) || 0,
            externalUrl: String(item.attributes?.url || ''),
            source: 'catalog',
          });
        } else {
          const payload = await apiJson('/api/music/apple/search?q=' + encodeURIComponent(clean));
          results = Array.isArray(payload.results) ? payload.results : [];
        }
      }
      state.searchResults = results.map(normalizeSearchResult).filter((item) => item.id).slice(0, 60);
    } catch (error) {
      state.searchResults = [];
      showStatus(String(error?.message || 'Music search is unavailable.'), true);
    } finally {
      state.searchLoading = false;
      if (state.route === 'search') render();
    }
  }

  function renderSearchResults() {
    if (state.searchLoading) {
      return '<div class="hso-empty-state"><strong>Searching ' + esc(state.algorithm === 'spotify' ? 'Spotify' : state.algorithm === 'apple-music' ? 'Apple Music' : 'YouTube') + '</strong><p>Loading matching tracks, albums, artists and playlists…</p></div>';
    }
    if (!state.searchResults.length) {
      return '<div class="hso-empty-state"><strong>' + (state.query ? 'No matching music found' : 'Search your connected music') + '</strong>' +
        '<p>Search the selected provider. Results are loaded from its supported catalogue API.</p></div>';
    }
    const cards = state.searchResults.map((item, index) => {
      const artwork = imageUrl(item.artworkUrl);
      const action = item.type === 'track' ? 'data-open-search-track'
        : item.type === 'album' ? 'data-open-search-album'
        : item.type === 'artist' ? 'data-open-search-artist' : 'data-open-search-playlist';
      const description = item.type === 'track'
        ? item.artist || 'Track'
        : item.type === 'album' ? (item.artist || 'Album') + (item.releaseDate ? ' · ' + item.releaseDate.slice(0, 4) : '')
        : item.type === 'artist' ? 'Artist'
        : (item.artist || 'Playlist') + (item.trackCount ? ' · ' + item.trackCount + ' songs' : '');
      return '<button class="hso-music-placeholder" type="button" ' + action + '="' + index + '">' +
        '<span class="hso-music-placeholder-art">' + (artwork
          ? '<img src="' + esc(artwork) + '" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover;border-radius:inherit">'
          : item.type === 'artist' ? '◉' : '♫') + '</span>' +
        '<strong>' + esc(item.title) + '</strong><small>' + esc(description) + '</small></button>';
    }).join('');
    return '<div class="hso-music-shelf hso-music-search-results">' + cards + '</div>';
  }

  async function getAppleAlbumArtistIdentity(albumId, fallbackName = 'Unknown artist') {
    const music = window.MusicKit?.getInstance?.();
    if (!music?.isAuthorized) return { name: fallbackName };
    try {
      const relationship = await music.api.albumRelationship(String(albumId), 'artists');
      const relationArtist = musicKitResourceItems(relationship)[0];
      if (!relationArtist?.id) return { name: fallbackName };
      const profilePayload = await music.api.artist(String(relationArtist.id)).catch(() => null);
      const profile = musicKitResourceItems(profilePayload)[0] || relationArtist;
      return {
        id: String(relationArtist.id),
        name: String(profile.attributes?.name || relationArtist.attributes?.name || fallbackName),
        avatarUrl: String(profile.attributes?.artwork?.url || '').replace('{w}', '240').replace('{h}', '240'),
      };
    } catch {
      return { name: fallbackName };
    }
  }

  async function openSearchResult(index, expectedType) {
    const item = state.searchResults[Number(index)];
    if (!item || item.type !== expectedType) return;
    try {
      if (item.type === 'track') {
        state.queue = [item];
        state.queueIndex = 0;
        playQueue(0);
        return;
      }
      if (item.type === 'album' && item.provider === 'spotify') {
        const payload = await apiJson('/api/music/spotify/album?id=' + encodeURIComponent(item.id));
        renderCollection(payload.collection);
        return;
      }
      if (item.type === 'artist' && item.provider === 'spotify') {
        const payload = await apiJson('/api/music/spotify/artist?id=' + encodeURIComponent(item.id));
        renderArtist(payload.artist);
        return;
      }
      if (item.type === 'playlist' && item.provider === 'spotify') {
        const payload = await apiJson('/api/music/spotify/playlist?id=' + encodeURIComponent(item.id));
        renderCollection(payload.collection);
        return;
      }
      if (item.type === 'album' && item.provider === 'apple') {
        const view = item.source === 'library' ? 'album' : 'catalog-album';
        const payload = await apiJson('/api/music/apple/library?view=' + view + '&id=' + encodeURIComponent(item.id));
        if (!payload.collection) throw new Error('APPLE_MUSIC_ALBUM_UNAVAILABLE');
        renderCollection(payload.collection);
        return;
      }
      if (item.type === 'playlist' && item.provider === 'apple') {
        state.providerPlaylists = [item];
        await openProviderPlaylist(0);
        return;
      }
      if (item.type === 'artist' && item.provider === 'apple') {
        const view = item.source === 'library' ? 'artist' : 'catalog-artist';
        const payload = await apiJson('/api/music/apple/library?view=' + view + '&id=' + encodeURIComponent(item.id));
        if (!payload.artist) throw new Error('APPLE_MUSIC_ARTIST_UNAVAILABLE');
        renderArtist(payload.artist);
        return;
      }
      if (item.type === 'artist') {
        renderArtist({ name: item.title, image: item.artworkUrl, externalUrl: item.externalUrl });
        showStatus('Artist profile opened. This provider has not supplied a complete artist discography adapter yet.');
        return;
      }
      if (item.type === 'album') {
        renderCollection({ ...item, type: 'album', tracks: [] });
        showStatus('Album details opened. Track catalogue data is not available from this source yet.');
        return;
      }
      if (item.type === 'playlist') {
        state.providerPlaylists = [item];
        await openProviderPlaylist(0);
      }
    } catch (error) {
      showStatus(String(error?.message || 'Could not open this music item.'), true);
    }
  }

  function section(title, description) {
    return '<section class="hso-music-section"><div class="hso-music-section-head"><h2>' + esc(title) +
      '</h2><span>' + esc(description || '') + '</span></div>' +
      '<div class="hso-empty-state"><strong>' + esc(title) + ' is not available yet</strong>' +
      '<p>' + esc(description || 'This provider has not returned this section.') + '</p></div></section>';
  }

  function recommendationAlgorithmOption(value, label, icon) {
    const selected = state.algorithm === value;
    return '<button class="hso-music-algorithm-option" type="button" data-music-algorithm-option="' + value +
      '" aria-label="' + label + '" title="' + label + '" aria-pressed="' + String(selected) + '">' +
      '<img src="' + icon + '" alt="" loading="lazy"></button>';
  }

  function renderRecommendationAlgorithmMenu() {
    const options = [
      { value: 'youtube-music', label: 'YouTube Music', icon: '/assets/web/youtube_music.svg' },
      { value: 'spotify', label: 'Spotify', icon: '/assets/web/spotify.svg' },
      { value: 'apple-music', label: 'Apple Music', icon: '/assets/web/apple_music.svg' },
    ];
    const chosen = options.find((option) => option.value === state.algorithm) || options[0];
    return '<div class="hso-music-algorithm-menu" data-music-algorithm-menu>' +
      '<button class="hso-music-algorithm-toggle" type="button" data-music-algorithm-toggle ' +
      'aria-label="Recommendation algorithm: ' + chosen.label + '" title="Recommendation algorithm: ' + chosen.label +
      '" aria-haspopup="true" aria-expanded="false"><img src="' + chosen.icon + '" alt="" loading="lazy">' +
      '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 6 4.5 4 4.5-4"/></svg></button>' +
      '<div class="hso-music-algorithm-options" data-music-algorithm-options role="group" aria-label="Recommendation algorithm" hidden>' +
      options.map((option) => recommendationAlgorithmOption(option.value, option.label, option.icon)).join('') +
      '</div></div>';
  }

  function renderRecentShelf() {
    const remote = state.providerRecentlyPlayed.slice(0, 8);
    const recent = remote.length ? remote : state.library.recentlyPlayed.slice(0, 8);
    const providerLabel = remote.length
      ? '<span>From ' + esc(state.providerConnections[selectedProviderKey()]?.accountName ||
        (selectedProviderKey() === 'apple' ? 'Apple Music' : selectedProviderKey() === 'youtube' ? 'YouTube' : 'Spotify')) + '</span>'
      : '';
    const heading = '<div class="hso-music-section-head hso-music-recent-head">' +
      '<div class="hso-music-recent-heading">' + renderRecommendationAlgorithmMenu() + '<h2>Recently Played</h2></div>' +
      providerLabel + '</div>';
    if (!recent.length) {
      const message = state.providerLoading
        ? 'Loading recently played tracks…'
        : 'No recently played tracks are available yet.';
      return '<section class="hso-music-section">' + heading +
        '<div class="hso-empty-state"><strong>Recently Played is not available yet</strong><p>' + esc(message) + '</p></div></section>';
    }
    return '<section class="hso-music-section">' + heading +
      '<div class="hso-music-shelf">' + recent.map((track, index) => {
        const item = typeof track === 'object' ? track : { id: track, title: 'Previously played track', artist: 'Unknown artist' };
        const art = imageUrl(item.artworkUrl);
        return '<button class="hso-music-placeholder" type="button" ' + (remote.length ? 'data-play-provider-recent="' : 'data-play-recent="') + index + '">' +
          '<span class="hso-music-placeholder-art">' + (art ? '<img src="' + esc(art) + '" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover;border-radius:inherit">' : '♫') + '</span>' +
          '<strong>' + esc(item.title || 'Previously played track') + '</strong><small>' + esc(item.artist || 'Unknown artist') + '</small></button>';
      }).join('') + '</div></section>';
  }

  function renderRecommendationShelf() {
    const recommendations = state.providerRecommendations.slice(0, 10);
    const provider = selectedProviderKey();
    const label = provider === 'spotify' ? 'Spotify top tracks'
      : provider === 'apple' ? 'Apple Music · For You'
        : 'YouTube Music';
    if (!recommendations.length) {
      return section('Made for you',
        state.providerLoading ? 'Loading personalized listening data…'
          : provider === 'youtube' ? 'YouTube Music does not expose personalized recommendations through its public API.'
            : 'Your provider has not returned personalized listening data yet.');
    }
    const cards = recommendations.map((item, index) => {
      const artwork = imageUrl(item.artworkUrl);
      const isTrack = item.type === 'track';
      const action = isTrack ? 'data-play-recommendation' : 'data-open-recommendation';
      const detail = item.type === 'playlist' ? 'Playlist'
        : item.type === 'album' ? 'Album'
          : item.type === 'artist' ? 'Artist'
            : item.artist || 'Apple Music';
      return '<button class="hso-music-placeholder" type="button" ' + action + '="' + index + '">' +
        '<span class="hso-music-placeholder-art">' + (artwork
          ? '<img src="' + esc(artwork) + '" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover;border-radius:inherit">'
          : '♫') + '</span><strong>' + esc(item.title || 'Recommended for you') + '</strong><small>' +
        esc(detail) + '</small></button>';
    }).join('');
    return '<section class="hso-music-section"><div class="hso-music-section-head"><h2>Made for you</h2><span>' + esc(label) + '</span></div>' +
      '<div class="hso-music-shelf">' + cards + '</div></section>';
  }

  function renderHome() {
    const provider = selectedProviderKey();
    const connected = Boolean(state.providerConnections[provider]?.connected) ||
      (provider === 'apple' && localStorage.getItem('hsocrack:apple-music-authorized:v1') === 'true');
    return renderRecentShelf() +
      renderRecommendationShelf() +
      section('New Releases', connected
        ? 'New-release discovery is not provided by the selected public catalogue API yet.'
        : 'New music will appear after a provider is connected.');
  }
  function renderLanding(route) {
    const titles = {
      new: ['New', 'Personalized picks and music discovery from your connected service.'],
      radio: ['Radio', 'Stations and mixes from your connected service.'],
      pins: ['Pins', 'Your pinned albums, artists, and playlists.'],
      library: ['Your Library', 'Saved music from your connected Apple Music account.'],
      playlists: ['Playlists', 'Your playlists from connected services and HSoCrack.'],
      search: ['Search', 'Search across your connected music sources.'],
    };
    const [title, description] = titles[route] || titles.home;
    if (route === 'library') {
      const trackCards = state.providerLibraryTracks.slice(0, 40).map((track, index) => {
        const art = imageUrl(track.artworkUrl);
        return '<button class="hso-music-placeholder" type="button" data-play-library-track="' + index + '">' +
          '<span class="hso-music-placeholder-art">' + (art ? '<img src="' + esc(art) + '" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover;border-radius:inherit">' : '♫') + '</span>' +
          '<strong>' + esc(track.title) + '</strong><small>' + esc(track.artist || 'Unknown artist') + '</small></button>';
      }).join('');
      const albumCards = state.providerLibraryAlbums.map((album, index) => {
        const art = imageUrl(album.artworkUrl);
        return '<button class="hso-music-placeholder" type="button" data-open-library-album="' + index + '">' +
          '<span class="hso-music-placeholder-art">' + (art ? '<img src="' + esc(art) + '" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover;border-radius:inherit">' : '♫') + '</span>' +
          '<strong>' + esc(album.title) + '</strong><small>' + esc(album.artist || 'Album') + '</small></button>';
      }).join('');
      const artistCards = state.providerLibraryArtists.map((artist, index) => {
        const art = imageUrl(artist.artworkUrl);
        return '<button class="hso-music-placeholder" type="button" data-open-library-artist="' + index + '">' +
          '<span class="hso-music-placeholder-art">' + (art ? '<img src="' + esc(art) + '" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover;border-radius:inherit">' : '◉') + '</span>' +
          '<strong>' + esc(artist.title || artist.name) + '</strong><small>Artist</small></button>';
      }).join('');
      if (state.providerLoading) {
        return '<div class="hso-page-heading"><div><h1>Your Library</h1><p>Loading your Apple Music library…</p></div></div>' +
          '<div class="hso-empty-state"><strong>Fetching your saved music</strong><p>HSoCrack is loading your saved songs, albums, and artists.</p></div>';
      }
      if (!state.providerConnections.apple?.connected) {
        return '<div class="hso-page-heading"><div><h1>Your Library</h1><p>' + esc(description) + '</p></div></div>' +
          '<div class="hso-empty-state"><strong>Apple Music is not connected</strong><p>Connect Apple Music in Account Center → Connections to load your personal library.</p>' +
          '<button class="hso-media-button primary" type="button" data-music-connect>Open Connections</button></div>';
      }
      return '<div class="hso-page-heading"><div><h1>Your Library</h1><p>Saved to your Apple Music account</p></div></div>' +
        (trackCards ? '<section class="hso-music-section"><div class="hso-music-section-head"><h2>Songs</h2><span>' + state.providerLibraryTracks.length + ' saved</span></div><div class="hso-music-shelf">' + trackCards + '</div></section>' : section('Songs', 'No saved songs were returned by Apple Music.')) +
        (albumCards ? '<section class="hso-music-section"><div class="hso-music-section-head"><h2>Albums</h2><span>' + state.providerLibraryAlbums.length + ' saved</span></div><div class="hso-music-shelf">' + albumCards + '</div></section>' : '') +
        (artistCards ? '<section class="hso-music-section"><div class="hso-music-section-head"><h2>Artists</h2><span>' + state.providerLibraryArtists.length + ' followed</span></div><div class="hso-music-shelf">' + artistCards + '</div></section>' : '') +
        (!trackCards && !albumCards && !artistCards ? '<div class="hso-empty-state"><strong>Your Apple Music library is empty or unavailable</strong><p>Try refreshing the Apple Music connection in Account Center.</p></div>' : '');
    }
    if (route === 'pins' && state.library.pins.length) {
      return '<div class="hso-music-section-head"><h2>Pins</h2></div>' +
        '<div class="hso-empty-state"><strong>' + state.library.pins.length + ' pinned item(s)</strong>' +
        '<p>Pinned items are kept in this browser until a provider library is linked.</p></div>';
    }
    if (route === 'playlists') {
      const providerCards = state.providerPlaylists.map((playlist, index) => {
        const artwork = imageUrl(playlist.artworkUrl);
        return '<button class="hso-music-placeholder" type="button" data-open-provider-playlist="' + index + '">' +
          '<span class="hso-music-placeholder-art">' + (artwork ? '<img src="' + esc(artwork) + '" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover;border-radius:inherit">' : '♫') + '</span>' +
          '<strong>' + esc(playlist.title) + '</strong><small>' + esc(playlist.artist || 'Playlist') + ' · ' + esc(playlist.trackCount || 0) + ' songs</small></button>';
      }).join('');
      const localCards = state.library.playlists.map((playlist, index) =>
        '<button class="hso-media-button" type="button" data-open-playlist="' + index + '">' + esc(playlist.title) + '</button>'
      ).join('');
      if (providerCards || localCards) {
        return '<section class="hso-music-section"><div class="hso-music-section-head"><h2>Playlists</h2>' +
          '<span>Connected services</span></div>' +
          (providerCards ? '<div class="hso-music-shelf">' + providerCards + '</div>' : '') + localCards +
          '</section>';
      }
      if (state.providerLoading) {
        return '<div class="hso-empty-state"><strong>Loading your playlists</strong><p>Checking the selected music provider…</p></div>';
      }
    }
    if (route === 'new') {
      return '<div class="hso-page-heading"><div><h1>New</h1><p>' + esc(description) + '</p></div></div>' +
        renderRecommendationShelf() + renderRecentShelf();
    }
    if (route === 'search') {
      return '<div class="hso-page-heading"><div><h1>Search</h1><p>Results from the selected music provider.</p></div></div>' +
        (state.query ? '<p class="hso-status-line">Results for “' + esc(state.query) + '”</p>' : '') + renderSearchResults();
    }
    return '<div class="hso-page-heading"><div><h1>' + esc(title) + '</h1><p>' + esc(description) + '</p></div></div>' +
      '<div class="hso-empty-state"><strong>Your music will appear here</strong>' +
      '<p>Link a music service in Account Center → Connections to load your playlists and listening history.</p>' +
      '<button class="hso-media-button primary" type="button" data-music-connect>Open Connections</button></div>';
  }

  function trackMarkers(track) {
    const markers = [];
    if (track.popular) markers.push('<span title="Popular track" aria-label="Popular track">↗</span>');
    if (track.inLibrary || state.library.tracks.includes(String(track.id))) {
      markers.push('<span title="In your library" aria-label="In your library">＋</span>');
    }
    const playlists = Array.isArray(track.playlists) && track.playlists.length
      ? track.playlists
      : state.collection?.type === 'playlist' ? [{ title: state.collection.title }] : [];
    for (const playlist of playlists.slice(0, 2)) {
      markers.push('<span title="In ' + esc(playlist.title || playlist.name || 'a playlist') +
        '" aria-label="In a playlist">▤</span>');
    }
    return markers.join('');
  }

  function trackRow(track, index, mode, collection) {
    const isPlaylist = mode === 'playlist';
    const id = String(track.id || track.videoId || index);
    const title = cleanAlbumTitle(track);
    const subtitle = isPlaylist ? playlistArtistLine(track) : featureMarkup(track);
    const cover = imageUrl(track.artworkUrl || track.cover || track.albumArt || collection?.artworkUrl);
    const leading = isPlaylist
      ? '<img class="hso-music-track-cover" src="' + esc(cover || '') + '" alt="" loading="lazy">'
      : '<span class="hso-music-track-markers">' + trackMarkers(track) + '</span>';
    const number = isPlaylist ? '' : '<span class="hso-music-track-index">' + (index + 1) + '</span>';
    const meta = [track.bpm ? Math.round(Number(track.bpm)) + ' BPM' : '', track.key || ''].filter(Boolean).join(' · ');
    return '<div class="hso-music-track" data-track-mode="' + (isPlaylist ? 'playlist' : 'album') +
      '" data-track-id="' + esc(id) + '" style="position:relative" role="listitem">' +
      '<span class="hso-music-track-leading">' + leading + '</span>' + number +
      '<div class="hso-music-track-main"><div class="hso-music-track-copy"><span class="hso-music-track-title">' +
      '<button type="button" data-play-track="' + esc(id) + '" style="padding:0;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer">' +
      esc(title) + '</button></span>' + (subtitle || '') + '</div></div>' +
      '<span class="hso-music-track-meta hso-track-audio-meta">' + esc(meta || '—') + '</span>' +
      '<span class="hso-music-track-meta">' + esc(formatDuration(track.durationSeconds ?? track.duration ?? track.length)) + '</span>' +
      '<div class="hso-music-track-tools"><button class="hso-music-icon-button" type="button" data-add-track="' + esc(id) +
      '" aria-label="Add ' + esc(title) + ' to library" title="Add to library">＋</button>' +
      '<button class="hso-music-icon-button" type="button" data-track-menu="' + esc(id) +
      '" aria-label="More actions for ' + esc(title) + '" title="More actions">···</button></div>' +
      (state.menuTrackId === id ? '<div class="hso-music-track-menu" role="menu">' +
        '<button type="button" data-add-track="' + esc(id) + '">Add to library</button>' +
        '<button type="button" data-pin-track="' + esc(id) + '">Pin track</button>' +
        '<button type="button" data-music-artist="' + esc(mainArtist(track)) + '"' +
        (track.artists?.[0]?.id ? ' data-music-artist-id="' + esc(track.artists[0].id) + '"' : '') +
        (track.provider ? ' data-music-provider="' + esc(track.provider) + '"' : '') +
        '>Go to artist</button>' +
      '</div>' : '') + '</div>';
  }

  function renderCollection(collection) {
    state.collection = collection;
    state.artist = null;
    state.route = 'collection';
    const kind = String(collection.type || 'album').toLowerCase();
    const isPlaylist = kind === 'playlist';
    const tracks = Array.isArray(collection.tracks) ? collection.tracks : [];
    const image = imageUrl(collection.artworkUrl || collection.cover);
    const authorValue = collection.artist || collection.author || 'Unknown artist';
    const author = String(typeof authorValue === 'object' ? authorValue?.name || 'Unknown artist' : authorValue);
    const authorId = String(typeof authorValue === 'object' ? authorValue?.id || '' : collection.artistId || '');
    const avatar = imageUrl(collection.artistAvatar || collection.authorAvatar || collection.artist?.avatarUrl);
    const releaseDate = collection.releaseDate || collection.release_date || 'Release date unavailable';
    const labels = (Array.isArray(collection.labels) ? collection.labels : [collection.label])
      .map((label) => typeof label === 'string' ? label : label?.name)
      .filter(Boolean);
    const controls = isPlaylist
      ? '<button class="hso-media-button" type="button" data-shuffle>Shuffle</button><button class="hso-media-button primary" type="button" data-play-collection>Play</button><button class="hso-media-button" type="button" data-edit-playlist>Edit</button>'
      : '<button class="hso-media-button" type="button" data-shuffle>Shuffle</button><button class="hso-media-button primary" type="button" data-play-collection>Play</button><button class="hso-media-button" type="button" data-add-collection>Add to library</button>';
    content.innerHTML = '<div class="hso-music-detail"><header class="hso-music-detail-hero">' +
      '<img class="hso-music-detail-cover" src="' + esc(image || '') + '" alt="' + esc(collection.title || '') + ' artwork">' +
      '<div class="hso-music-detail-copy"><span class="hso-music-eyebrow">' + esc(isPlaylist ? 'Playlist' : kind === 'ep' ? 'EP' : 'Album') + '</span>' +
      '<h1>' + esc(collection.title || 'Untitled') + '</h1><div class="hso-music-detail-creator">' +
      (avatar ? '<img src="' + esc(avatar) + '" alt="">' : '<span class="hso-music-artist-avatar">' + esc(author.slice(0, 1)) + '</span>') +
      '<button type="button" data-music-artist="' + esc(author) + '"' +
      (authorId ? ' data-music-artist-id="' + esc(authorId) + '"' : '') +
      (collection.provider ? ' data-music-provider="' + esc(collection.provider) + '"' : '') +
      '>' + esc(author) + '</button></div>' +
      '<div class="hso-music-detail-actions">' + controls + '</div></div></header>' +
      '<section class="hso-music-section"><div class="hso-music-section-head"><h2>Songs</h2><span>' + tracks.length + ' tracks</span></div>' +
      (isPlaylist
        ? '<div class="hso-music-track-head" data-track-mode="playlist"><span>ARTWORK</span><span>SONG</span><span>BPM / KEY</span><span>TIME</span><span></span></div>'
        : '<div class="hso-music-track-head" data-track-mode="album"><span></span><span>#</span><span>SONG</span><span>BPM / KEY</span><span>TIME</span><span></span></div>') +
      '<div role="list">' + tracks.map((track, index) => trackRow(track, index, isPlaylist ? 'playlist' : 'album', collection)).join('') + '</div></section>' +
      '<footer class="hso-music-detail-footer">' + (isPlaylist
        ? '<span>' + tracks.length + ' songs, <strong>' + esc(totalDuration(tracks)) + '</strong></span>'
        : '<span>Release date: <strong>' + esc(releaseDate) + '</strong></span>' +
          '<span>' + tracks.length + ' songs · <strong>' + esc(totalDuration(tracks)) + '</strong></span>' +
          '<span>Record label(s): <strong>' + esc(labels.join(', ') || 'Not listed') + '</strong></span>'
      ) + (collection.externalUrl && /^https:\/\//i.test(collection.externalUrl)
        ? '<span class="hso-music-source-attribution">Source: <a href="' + esc(collection.externalUrl) + '" target="_blank" rel="noopener noreferrer">' +
          esc(collection.provider === 'spotify' ? 'Spotify' : collection.provider === 'apple' ? 'Apple Music' : collection.provider === 'youtube' ? 'YouTube' : 'Open source') +
          '</a></span>'
        : '') + '</footer></div>';
  }

  function renderArtist(artist) {
    state.artist = artist;
    state.collection = null;
    state.route = 'artist';
    const image = imageUrl(artist.image || artist.artworkUrl);
    const tracks = Array.isArray(artist.topTracks) ? artist.topTracks : [];
    const albums = Array.isArray(artist.albums) ? artist.albums : [];
    content.innerHTML = '<div class="hso-music-detail"><header class="hso-music-detail-hero">' +
      '<img class="hso-music-detail-cover" src="' + esc(image || '') + '" alt="' + esc(artist.name || 'Artist') + '" style="border-radius:50%">' +
      '<div class="hso-music-detail-copy"><span class="hso-music-eyebrow">Artist</span><h1>' + esc(artist.name || 'Artist') +
      '</h1><p>' + esc(artist.description || '') + '</p><div class="hso-music-detail-actions">' +
      '<button class="hso-media-button primary" type="button" data-play-artist>Play</button>' +
      '<button class="hso-media-button" type="button" data-shuffle>Shuffle</button>' +
      '<button class="hso-media-button" type="button" data-pin-artist>Pin artist</button></div></div></header>' +
      '<section class="hso-music-section"><div class="hso-music-section-head"><h2>Top Songs</h2></div>' +
      '<div role="list">' + tracks.map((track, index) => trackRow(track, index, 'playlist', artist)).join('') +
      '</div></section><section class="hso-music-section"><div class="hso-music-section-head"><h2>Albums</h2></div>' +
      (albums.length ? '<div class="hso-music-shelf">' + albums.map((album, index) =>
        '<button class="hso-music-placeholder" type="button" data-open-artist-album="' + index + '">' +
        '<span class="hso-music-placeholder-art">' + (imageUrl(album.artworkUrl) ? '<img src="' + esc(imageUrl(album.artworkUrl)) + '" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:inherit">' : '♫') +
        '</span><strong>' + esc(album.title || 'Album') + '</strong><small>' + esc(album.releaseDate || '') + '</small></button>'
      ).join('') + '</div>' : '<div class="hso-empty-state"><strong>No albums available</strong><p>Albums will appear when the artist catalogue is connected.</p></div>') +
      '</section></div>';
  }

  function updatePlayer() {
    if (!mini) return;
    const track = state.currentTrack;
    const title = track ? cleanAlbumTitle(track) : 'Choose a song to begin';
    const artist = track ? mainArtist(track) : 'Your connected music will appear here';
    const cover = imageUrl(track?.artworkUrl || track?.cover || track?.albumArt);
    const titleNode = mini.querySelector('[data-now-title]');
    const artistNode = mini.querySelector('[data-now-artist]');
    const coverNode = mini.querySelector('[data-now-cover]');
    if (titleNode) titleNode.textContent = title;
    if (artistNode) artistNode.textContent = artist;
    if (coverNode) {
      if (cover) {
        if (coverNode.getAttribute('src') !== cover) coverNode.src = cover;
        coverNode.hidden = false;
      } else {
        coverNode.removeAttribute('src');
        coverNode.hidden = true;
      }
    }
    const play = mini.querySelector('[data-player-play]');
    if (play) {
      play.innerHTML = state.isPlaying
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5h3v14H8zm6 0h3v14h-3z"/></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7Z"/></svg>';
      play.setAttribute('aria-label', state.isPlaying ? 'Pause' : 'Play');
      play.setAttribute('title', state.isPlaying ? 'Pause' : 'Play');
    }
    const shuffle = mini.querySelector('[data-player-shuffle]');
    if (shuffle) shuffle.setAttribute('aria-pressed', String(state.shuffle));
    const repeat = mini.querySelector('[data-player-repeat]');
    if (repeat) repeat.setAttribute('aria-pressed', String(state.repeat !== 'off'));
    const quality = mini.querySelector('[data-player-quality]');
    if (quality) {
      const value = state.settings.quality || 'high-quality';
      const asset = QUALITY_ASSETS[value];
      quality.innerHTML = asset
        ? '<img src="' + asset + '" alt="' + esc(value.replaceAll('-', ' ')) + '">'
        : '<span class="hso-music-quality-text">HIGH QUALITY</span>';
    }
    const duration = toSeconds(track?.durationSeconds ?? track?.duration ?? track?.length);
    const timeline = mini.querySelector('[data-player-timeline]');
    if (timeline) {
      timeline.max = String(Math.max(1, duration));
      timeline.value = String(Math.min(duration, state.seek));
    }
    const fill = mini.querySelector('.hso-music-timeline-fill');
    if (fill) fill.style.width = duration ? (Math.min(1, state.seek / duration) * 100) + '%' : '0%';
    updateLyricsHighlight();
  }

  function renderLyricsPanel() {
    const panel = root.querySelector('#hso-music-lyrics-panel');
    if (!panel) return;
    panel.hidden = !state.lyricsOpen;
    panel.setAttribute('aria-hidden', String(!state.lyricsOpen));
    if (!state.lyricsOpen) return;
    const track = state.currentTrack;
    const lines = Array.isArray(state.lyricsResult?.lines) ? state.lyricsResult.lines : [];
    panel.innerHTML = '<header class="hso-music-lyrics-head"><div><span class="hso-music-eyebrow">Synced Lyrics</span>' +
      '<h2>' + esc(track ? cleanAlbumTitle(track) : 'Lyrics') + '</h2><p>' +
      esc(track ? mainArtist(track) : '') + (state.lyricsResult?.provider ? ' · ' + esc(state.lyricsResult.provider) : '') +
      '</p></div><button class="hso-media-button" type="button" data-close-lyrics aria-label="Close lyrics">Close</button></header>' +
      (state.lyricsLoading
        ? '<div class="hso-empty-state"><strong>Finding synchronized lyrics</strong><p>Checking the providers in your saved order…</p></div>'
        : lines.length
          ? '<div class="hso-music-lyrics-lines" role="list">' + lines.map((line, index) =>
              '<div class="hso-music-lyrics-line" role="listitem" data-lyric-line="' + index + '" data-start-ms="' +
              Math.max(0, Number(line.startMs) || 0) + '" data-end-ms="' + Math.max(0, Number(line.endMs) || 0) + '">' +
              esc(line.text || '') + '</div>'
            ).join('') + '</div>'
          : '<div class="hso-empty-state"><strong>' + esc(state.lyricsStatus || 'Synchronized lyrics were not found') +
            '</strong><p>Apple Music, Spotify and YouTube Music do not expose public lyric text through their standard playback APIs. HSoCrack checks the supported synced-lyrics providers configured in Account Center → Audio.</p></div>');
    state.lyricsLastActive = -1;
    updateLyricsHighlight(true);
  }

  function updateLyricsHighlight(force = false) {
    if (!state.lyricsOpen) return;
    const panel = root.querySelector('#hso-music-lyrics-panel');
    if (!panel) return;
    const positionMs = Math.max(0, Number(state.seek) || 0) * 1000;
    const nodes = [...panel.querySelectorAll('[data-lyric-line]')];
    let active = -1;
    for (let index = 0; index < nodes.length; index += 1) {
      const start = Number(nodes[index].dataset.startMs) || 0;
      const end = Number(nodes[index].dataset.endMs) || 0;
      if (positionMs >= start && positionMs < end) { active = index; break; }
    }
    if (active !== state.lyricsLastActive || force) {
      nodes.forEach((node, index) => node.classList.toggle('is-active', index === active));
      if (active >= 0 && (force || state.lyricsLastActive !== active)) {
        nodes[active].scrollIntoView?.({ block: 'center', behavior: force ? 'auto' : 'smooth' });
      }
      state.lyricsLastActive = active;
    }
  }

  async function openLyrics() {
    const track = state.currentTrack;
    if (!track) {
      showStatus('Choose a song before opening lyrics.', true);
      return;
    }
    const provider = String(track.provider || '').toLowerCase();
    if (['spotify', 'apple', 'youtube'].includes(provider)) {
      state.lyricsRequestSeq += 1;
      state.lyricsOpen = true;
      state.lyricsLoading = false;
      state.lyricsResult = null;
      state.lyricsStatus = provider === 'apple' && track.hasLyrics === true
        ? 'Apple Music reports lyrics are available for this song, but MusicKit does not provide the lyric text to HSoCrack. Use the lyrics experience in Apple Music.'
        : provider === 'apple'
          ? 'MusicKit content cannot be synchronized with third-party lyric text unless Apple permits it. HSoCrack does not overlay external lyrics on Apple Music playback.'
          : provider === 'spotify'
            ? 'Spotify does not permit integrating its audio streams with third-party lyric content. HSoCrack does not synchronize external lyrics with Spotify playback.'
            : 'Third-party synchronized lyrics are not loaded over YouTube playback. Use the playback source’s own lyric controls where available.';
      renderLyricsPanel();
      return;
    }
    const requestId = ++state.lyricsRequestSeq;
    const trackKey = String(track.provider || '') + ':' + String(track.id || track.videoId || '');
    state.lyricsOpen = true;
    state.lyricsLoading = true;
    state.lyricsResult = null;
    state.lyricsStatus = '';
    renderLyricsPanel();
    try {
      const payload = await apiJson('/api/music/lyrics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trackId: String(track.id || track.videoId || ''),
          videoId: String(track.videoId || ''),
          title: cleanAlbumTitle(track),
          artist: mainArtist(track),
          album: String(track.albumName || track.album?.name || state.collection?.title || ''),
          durationSeconds: toSeconds(track.durationSeconds ?? track.duration ?? track.length),
        }),
      });
      const currentKey = String(state.currentTrack?.provider || '') + ':' +
        String(state.currentTrack?.id || state.currentTrack?.videoId || '');
      if (requestId !== state.lyricsRequestSeq || currentKey !== trackKey) return;
      state.lyricsResult = payload;
      state.lyricsStatus = '';
    } catch (error) {
      const currentKey = String(state.currentTrack?.provider || '') + ':' +
        String(state.currentTrack?.id || state.currentTrack?.videoId || '');
      if (requestId !== state.lyricsRequestSeq || currentKey !== trackKey) return;
      state.lyricsResult = null;
      state.lyricsStatus = error.status === 404
        ? 'No synchronized lyrics were found in your enabled providers.'
        : error.status === 429
          ? 'Lyrics are being requested too quickly. Try again shortly.'
          : 'The lyrics providers are temporarily unavailable.';
    } finally {
      if (requestId === state.lyricsRequestSeq) {
        state.lyricsLoading = false;
        renderLyricsPanel();
      }
    }
  }

  function renderMiniPlayer() {
    if (!mini) return;
    mini.innerHTML = '<div class="hso-music-now-playing">' +
      '<button class="hso-music-now-cover" data-expand-player type="button" aria-label="Open expanded player">' +
      '<span class="hso-music-cover-fallback" aria-hidden="true">♫</span>' +
      '<img data-now-cover alt="" src="">' +
      '</button>' +
      '<div class="hso-music-now-copy"><span class="hso-music-now-kicker">NOW PLAYING</span>' +
      '<strong data-now-title>Choose a song to begin</strong>' +
      '<span data-now-artist>Your connected music will appear here</span></div>' +
      '<span class="hso-music-quality" data-player-quality><span class="hso-music-quality-text">HIGH QUALITY</span></span></div>' +
      '<div class="hso-music-player-controls">' +
      '<button class="hso-music-icon-button" data-player-shuffle type="button" aria-label="Shuffle" title="Shuffle" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 3h5v5M4 20l6-6m4-4 7-7M14 19h7v-5M4 4l5 5m6 6 3 3"/></svg></button>' +
      '<button class="hso-music-icon-button" data-player-prev type="button" aria-label="Previous track" title="Previous track"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5v14M19 6l-10 6 10 6V6Z"/></svg></button>' +
      '<button class="hso-music-icon-button hso-music-player-control-main" data-player-play type="button" aria-label="Play" title="Play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7Z"/></svg></button>' +
      '<button class="hso-music-icon-button" data-player-next type="button" aria-label="Next track" title="Next track"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 5v14M5 6l10 6-10 6V6Z"/></svg></button>' +
      '<button class="hso-music-icon-button" data-player-repeat type="button" aria-label="Repeat" title="Repeat" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3"/></svg></button></div>' +
      '<div class="hso-music-player-actions"><button class="hso-music-icon-button" data-player-more type="button" aria-label="More player options" title="More options" aria-expanded="' + String(state.playerMenuOpen) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg></button>' +
      '<div class="hso-music-track-menu" data-player-menu' + (state.playerMenuOpen ? '' : ' hidden') + '>' +
      '<button type="button" data-player-lyrics>Lyrics</button><button type="button" data-player-audio>Audio settings</button><button type="button" data-music-connect>Music connections</button></div></div>' +
      '<div class="hso-music-timeline"><div class="hso-music-timeline-fill"></div><input type="range" min="0" max="1" step="1" value="0" data-player-timeline aria-label="Track timeline"></div>';
    updatePlayer();
  }

  function renderExpandedPlayer() {
    if (!expanded) return;
    const track = state.currentTrack;
    const cover = imageUrl(track?.artworkUrl || track?.cover || track?.albumArt);
    const stageMarkup = track?.provider === 'youtube'
      ? '<div class="hso-music-youtube-stage"><div id="hso-youtube-player" aria-label="' + esc(track.title || 'YouTube music video') + '"></div></div>'
      : '<img class="hso-music-expanded-art" src="' + esc(cover || '') + '" alt="Album artwork">';
    expanded.innerHTML = '<header class="hso-music-expanded-head"><span class="hso-music-eyebrow">Now Playing</span>' +
      '<button class="hso-media-button" type="button" data-close-expanded>Close</button></header>' +
      '<div class="hso-music-expanded-stage">' + stageMarkup +
      '<div class="hso-music-expanded-info"><span class="hso-music-eyebrow">HSoCrack Music</span>' +
      '<h1>' + esc(track ? cleanAlbumTitle(track) : 'Choose a song') + '</h1>' +
      '<p>' + esc(track ? mainArtist(track) : 'Connect a music service to start listening.') + '</p>' +
      '<div class="hso-music-detail-actions"><button class="hso-media-button" type="button" data-expanded-prev>Previous</button>' +
      '<button class="hso-media-button primary" type="button" data-expanded-play>' + (state.isPlaying ? 'Pause' : 'Play') + '</button>' +
      '<button class="hso-media-button" type="button" data-expanded-next>Next</button></div>' +
      '<p class="hso-status-line">Audio source: ' + (track?.provider ? esc(track.provider) : 'No provider connected') + '</p></div></div>' +
      '<footer class="hso-music-expanded-footer"><div class="hso-music-timeline"><div class="hso-music-timeline-fill"></div></div></footer>';
  }

  async function loadYouTubeIframeApi() {
    if (window.YT?.Player) return window.YT;
    if (!state.youtubeApiPromise) {
      state.youtubeApiPromise = new Promise((resolve, reject) => {
        const previous = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = () => {
          try { previous?.(); } catch {}
          if (window.YT?.Player) resolve(window.YT);
          else reject(new Error('YOUTUBE_PLAYER_API_UNAVAILABLE'));
        };
        let script = document.querySelector('script[data-hso-youtube-iframe-api]');
        if (!script) {
          script = document.createElement('script');
          script.dataset.hsoYoutubeIframeApi = 'true';
          script.src = 'https://www.youtube.com/iframe_api';
          script.async = true;
          script.onerror = () => reject(new Error('YOUTUBE_PLAYER_API_LOAD_FAILED'));
          document.head.appendChild(script);
        }
      }).catch((error) => {
        state.youtubeApiPromise = null;
        throw error;
      });
    }
    return state.youtubeApiPromise;
  }

  function clearYouTubeProgressTimer() {
    if (state.youtubeProgressTimer) window.clearInterval(state.youtubeProgressTimer);
    state.youtubeProgressTimer = null;
  }

  function stopYouTubePlayer() {
    clearYouTubeProgressTimer();
    try { state.youtubePlayer?.destroy?.(); } catch {}
    state.youtubePlayer = null;
  }

  function advanceYouTubeQueue() {
    if (!state.queue.length) return;
    if (state.repeat === 'one') {
      try {
        state.youtubePlayer?.seekTo?.(0, true);
        state.youtubePlayer?.playVideo?.();
      } catch {}
      return;
    }
    let nextIndex = state.queueIndex + 1;
    if (state.shuffle && state.queue.length > 1) {
      const choices = state.queue.map((_, index) => index).filter((index) => index !== state.queueIndex);
      nextIndex = choices[Math.floor(Math.random() * choices.length)];
    }
    if (nextIndex >= state.queue.length && state.repeat === 'all') nextIndex = 0;
    if (nextIndex >= 0 && nextIndex < state.queue.length) playQueue(nextIndex);
    else {
      state.isPlaying = false;
      updatePlayer();
    }
  }

  async function playYouTubeTrack(track) {
    window.HSoApplePrivatePlayer?.stop?.();
    const videoId = String(track?.videoId || track?.id || '');
    if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
      showStatus('This YouTube result does not have a valid video ID.', true);
      return;
    }
    stopYouTubePlayer();
    try {
      const YT = await loadYouTubeIframeApi();
      state.expanded = true;
      renderExpandedPlayer();
      expanded.hidden = false;
      expanded.setAttribute('aria-hidden', 'false');
      const mount = expanded.querySelector('#hso-youtube-player');
      if (!mount) throw new Error('YOUTUBE_PLAYER_CONTAINER_UNAVAILABLE');
      state.youtubePlayer = new YT.Player(mount, {
        width: '100%',
        height: '100%',
        videoId,
        playerVars: {
          autoplay: 1,
          playsinline: 1,
          rel: 0,
          origin: window.location.origin,
          enablejsapi: 1,
        },
        events: {
          onReady: (event) => {
            try { event.target.playVideo(); } catch {}
            clearYouTubeProgressTimer();
            state.youtubeProgressTimer = window.setInterval(() => {
              if (!state.youtubePlayer || state.currentTrack?.provider !== 'youtube') return;
              try {
                state.seek = Math.max(0, Math.floor(state.youtubePlayer.getCurrentTime() || 0));
                const duration = Math.max(0, Math.floor(state.youtubePlayer.getDuration() || 0));
                if (duration > 0 && state.currentTrack?.provider === 'youtube') {
                  state.currentTrack.durationSeconds = duration;
                }
                updatePlayer();
              } catch {}
            }, 750);
          },
          onStateChange: (event) => {
            const playing = YT.PlayerState.PLAYING;
            const paused = YT.PlayerState.PAUSED;
            const ended = YT.PlayerState.ENDED;
            if (event.data === playing) {
              state.isPlaying = true;
              showStatus('Playing through the official YouTube player.');
            } else if (event.data === paused || event.data === ended) {
              state.isPlaying = false;
            }
            updatePlayer();
            if (event.data === ended) advanceYouTubeQueue();
          },
          onError: (event) => {
            state.isPlaying = false;
            updatePlayer();
            showStatus(event.data === 101 || event.data === 150
              ? 'This video owner does not allow playback in embedded players.'
              : 'YouTube could not play this video (' + event.data + ').', true);
          },
        },
      });
      state.currentTrack = { ...track, provider: 'youtube', videoId };
      state.isPlaying = true;
      updatePlayer();
      showStatus('Opening the official YouTube player. Direct Music CDN extraction is not used.');
    } catch (error) {
      showStatus(String(error?.message || 'YouTube playback could not start.'), true);
    }
  }

  async function playAppleTrack(track) {
    stopYouTubePlayer();
    try {
      const music = window.MusicKit?.getInstance?.();
      if (!music?.isAuthorized) {
        if (!window.HSoApplePrivatePlayer?.play) await import('./apple-private-player.js');
        const privatePlayer = window.HSoApplePrivatePlayer;
        if (!privatePlayer?.play) throw new Error('Connect Apple Music in Account Center → Connections first.');
        await privatePlayer.play(track, { startTime: 0, volume: 1 });
        state.currentTrack = { ...track, provider: 'apple' };
        state.isPlaying = true;
        state.seek = 0;
        updatePlayer();
        if (state.expanded) renderExpandedPlayer();
        showStatus('Playing Apple Music through the browser protected-media player.');
        return;
      }
      const collection = state.collection;
      const selectedTrackId = String(track.appleCatalogId || track.id || '');
      let descriptor;
      if (collection?.provider === 'apple' && collection.id && collection.type === 'playlist') {
        descriptor = { playlist: String(collection.id) };
      } else if (collection?.provider === 'apple' && collection.id && ['album', 'ep'].includes(collection.type)) {
        descriptor = { album: String(collection.id) };
      } else if (track.externalUrl) {
        descriptor = { url: track.externalUrl };
      } else {
        descriptor = { song: selectedTrackId };
      }
      await music.setQueue(descriptor);
      if (descriptor.album || descriptor.playlist) {
        const targetIndex = Math.max(0, state.queue.findIndex((item) =>
          String(item.appleCatalogId || item.id || '') === selectedTrackId));
        const initialPosition = Math.max(0, Number(music.player.queue?.position) || 0);
        for (let index = initialPosition; index < targetIndex; index += 1) await music.player.skipToNextItem();
      }
      await music.player.play();
      state.currentTrack = track;
      state.isPlaying = true;
      updatePlayer();
      if (state.expanded) renderExpandedPlayer();
      showStatus('Playing through Apple Music.');
    } catch (error) {
      showStatus(String(error?.message || 'Apple Music playback could not start.'), true);
    }
  }

  async function toggleSpotifyPlayback() {
    try {
      const player = await initializeSpotifyPlayer();
      await player.activateElement?.();
      await player.togglePlay();
    } catch (error) {
      showStatus(String(error?.message || 'Spotify playback could not resume.'), true);
    }
  }

  async function setSpotifyPlaybackMode(kind, value) {
    try {
      const token = await apiJson('/api/music/spotify/token');
      const url = kind === 'shuffle'
        ? 'https://api.spotify.com/v1/me/player/shuffle?state=' + (value ? 'true' : 'false')
        : 'https://api.spotify.com/v1/me/player/repeat?state=' + encodeURIComponent(value);
      const response = await fetch(url, {
        method: 'PUT',
        headers: { Authorization: 'Bearer ' + token.accessToken },
      });
      if (!response.ok && response.status !== 204) throw new Error('Spotify playback settings could not be changed (' + response.status + ').');
    } catch (error) {
      showStatus(String(error?.message || 'Spotify playback settings could not be changed.'), true);
    }
  }

  function setTrack(track) {
    const previousKey = String(state.currentTrack?.provider || '') + ':' +
      String(state.currentTrack?.id || state.currentTrack?.videoId || '');
    const nextKey = String(track?.provider || '') + ':' +
      String(track?.id || track?.videoId || '');
    const trackChanged = Boolean(track && previousKey !== nextKey);
    state.currentTrack = track;
    state.seek = 0;
    state.isPlaying = false;
    if (trackChanged) {
      state.lyricsRequestSeq += 1;
      state.lyricsResult = null;
      state.lyricsStatus = '';
      state.lyricsLoading = false;
      state.lyricsLastActive = -1;
    }
    if (track) {
      state.queue = [...(state.queue.length ? state.queue : [track])];
      const trackKey = (item) => String(item?.id || item?.videoId || '');
      state.queueIndex = Math.max(0, state.queue.findIndex((item) => trackKey(item) === trackKey(track)));
      const id = trackKey(track);
      const recent = {
        id,
        title: cleanAlbumTitle(track),
        artist: mainArtist(track),
        artworkUrl: track.artworkUrl || track.cover || track.albumArt || '',
        durationSeconds: toSeconds(track.durationSeconds ?? track.duration ?? track.length),
        provider: String(track.provider || ''),
      };
      state.library.recentlyPlayed = [recent, ...state.library.recentlyPlayed.filter((value) =>
        String(typeof value === 'object' ? value?.id : value) !== id)].slice(0, 30);
      persistLibrary();
    }
    updatePlayer();
    if (state.expanded) renderExpandedPlayer();
    if (trackChanged && state.lyricsOpen) void openLyrics();
    if (track && !['spotify', 'apple', 'youtube'].includes(String(track.provider || ''))) {
      showStatus('This source does not expose an authorized audio playback adapter in HSoCrack yet.', true);
    }
  }

  function playQueue(index = state.queueIndex) {
    if (!state.queue.length || index < 0 || index >= state.queue.length) {
      showStatus('Choose a track from an album or playlist first.');
      return;
    }
    const track = state.queue[index];
    setTrack(track);
    if (track.provider === 'spotify') void playSpotifyTrack(track);
    else if (track.provider === 'apple') void playAppleTrack(track);
    else if (track.provider === 'youtube') {
      void playYouTubeTrack(track);
    } else {
      showStatus('No authorized playback provider is attached to this track.', true);
    }
  }

  function getTrack(id) {
    const collectionTracks = Array.isArray(state.collection?.tracks) ? state.collection.tracks : [];
    const artistTracks = Array.isArray(state.artist?.topTracks) ? state.artist.topTracks : [];
    return [...collectionTracks, ...artistTracks].find((track, index) =>
      String(track.id || track.videoId || index) === String(id));
  }

  async function addTrack(id) {
    const track = getTrack(id);
    if (!track) return;
    const key = String(track.id || track.videoId);
    if (!state.library.tracks.includes(key)) state.library.tracks.push(key);
    persistLibrary();
    if (track.provider === 'spotify' && track.uri) {
      try {
        await apiJson('/api/music/spotify/library', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ uri: track.uri }),
        });
        showStatus('Added to your Spotify library and HSoCrack library.');
      } catch (error) {
        showStatus(String(error?.message || 'Could not add this track to Spotify.'), true);
      }
    } else if (track.provider === 'apple') {
      try {
        const music = window.MusicKit?.getInstance?.();
        if (!music?.isAuthorized) throw new Error('Reconnect Apple Music in Account Center → Connections.');
        const songId = String(track.appleCatalogId || track.id || '').trim();
        if (!songId) throw new Error('APPLE_MUSIC_SONG_ID_MISSING');
        await music.api.music('/v1/me/library', { ids: [songId], l: 'en-us' }, {
          fetchOptions: { method: 'POST' },
        });
        track.inLibrary = true;
        showStatus('Added to your Apple Music library and HSoCrack library.');
      } catch (error) {
        showStatus(String(error?.message || 'Could not add this song to Apple Music.'), true);
      }
    } else {
      showStatus('Added to this browser’s HSoCrack music library.');
    }
    if (state.collection) renderCollection(state.collection);
    else if (state.artist) renderArtist(state.artist);
  }

  function pinTrack(id) {
    const track = getTrack(id);
    if (!track) return;
    const key = String(track.id || track.videoId);
    if (!state.library.pins.includes(key)) state.library.pins.push(key);
    persistLibrary();
    showStatus('Track pinned in this browser.');
  }

  function toggleTrackMenu(id) {
    state.menuTrackId = state.menuTrackId === id ? '' : id;
    if (state.collection) renderCollection(state.collection);
    else if (state.artist) renderArtist(state.artist);
  }

  function playCollection() {
    const tracks = state.collection?.tracks || state.artist?.topTracks || [];
    if (!tracks.length) { showStatus('There are no tracks to play yet.'); return; }
    state.queue = [...tracks];
    playQueue(state.shuffle ? Math.floor(Math.random() * state.queue.length) : 0);
  }

  function bindEvents() {
    root.addEventListener('click', (event) => {
      const target = event.target?.closest?.('button');
      if (!target) return;
      if (target.matches('[data-music-connect]')) { connectServices(); return; }
      if (target.matches('[data-music-algorithm-toggle]')) {
        const options = root.querySelector('[data-music-algorithm-options]');
        const open = target.getAttribute('aria-expanded') !== 'true';
        if (options) options.hidden = !open;
        target.setAttribute('aria-expanded', String(open));
        return;
      }
      if (target.matches('[data-music-algorithm-option]')) {
        const next = ['youtube-music', 'spotify', 'apple-music'].includes(target.dataset.musicAlgorithmOption)
          ? target.dataset.musicAlgorithmOption : 'youtube-music';
        const options = root.querySelector('[data-music-algorithm-options]');
        const toggle = root.querySelector('[data-music-algorithm-toggle]');
        if (options) options.hidden = true;
        toggle?.setAttribute('aria-expanded', 'false');
        if (state.algorithm === next) return;
        state.algorithm = next;
        state.providerLoaded.all = false;
        state.appleLibraryLoaded = false;
        try { localStorage.setItem('hsocrack:music-algorithm:v1', next); } catch {}
        window.dispatchEvent(new CustomEvent('hso:music-provider-changed', { detail: { provider: next } }));
        const label = next === 'spotify' ? 'Spotify' : next === 'apple-music' ? 'Apple Music' : 'YouTube Music';
        showStatus('Recommendation source set to ' + label + '.');
        void loadProviderData(true);
        if (state.route === 'search' && state.query) void searchProvider(state.query);
        render();
        return;
      }
      if (target.matches('[data-music-route]')) {
        state.route = target.dataset.musicRoute;
        state.collection = null;
        state.artist = null;
        render();
        return;
      }
      if (target.matches('[data-play-track]')) {
        const track = getTrack(target.dataset.playTrack);
        if (track) {
          state.queue = [...(state.collection?.tracks || state.artist?.topTracks || [track])];
          playQueue(state.queue.findIndex((item) => String(item.id) === String(track.id)));
        }
        return;
      }
      if (target.matches('[data-add-track]')) { addTrack(target.dataset.addTrack); return; }
      if (target.matches('[data-pin-track]')) { pinTrack(target.dataset.pinTrack); return; }
      if (target.matches('[data-track-menu]')) { toggleTrackMenu(target.dataset.trackMenu); return; }
      if (target.matches('[data-play-collection], [data-play-artist]')) { playCollection(); return; }
      if (target.matches('[data-shuffle]')) {
        state.shuffle = !state.shuffle;
        if (state.collection?.provider === 'spotify') void setSpotifyPlaybackMode('shuffle', state.shuffle);
        playCollection();
        showStatus(state.shuffle ? 'Shuffle is on.' : 'Shuffle is off.');
        return;
      }
      if (target.matches('[data-add-collection]') && state.collection) {
        const collection = state.collection;
        const key = String(collection.id || collection.title);
        const albums = Array.isArray(state.library.albums) ? state.library.albums : (state.library.albums = []);
        if (!albums.includes(key)) albums.push(key);
        persistLibrary();
        if (collection.provider === 'spotify' && collection.id) {
          void apiJson('/api/music/spotify/library', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ uri: 'spotify:album:' + collection.id }),
          }).then(() => showStatus('Added this album to your Spotify library.'))
            .catch((error) => showStatus(String(error?.message || 'Could not save this album to Spotify.'), true));
        } else if (collection.provider === 'apple' && collection.id) {
          void window.HSoMusicConnections?.loadMusicKit?.().then(() => {
            const music = window.MusicKit?.getInstance?.();
            if (!music?.isAuthorized) throw new Error('Reconnect Apple Music in Account Center → Connections.');
            return music.api.music('/v1/me/library', { ids: [String(collection.id)], l: 'en-us' }, {
              fetchOptions: { method: 'POST' },
            });
          }).then(() => showStatus('Added this album to your Apple Music library.'))
            .catch((error) => showStatus(String(error?.message || 'Could not save this album to Apple Music.'), true));
        } else {
          showStatus('Added to your HSoCrack music library in this browser.');
        }
        return;
      }
      if (target.matches('[data-edit-playlist]') && state.collection) {
        const title = window.prompt('Playlist name', state.collection.title || '');
        if (title?.trim()) {
          const nextTitle = title.trim().slice(0, 100);
          if (state.collection.provider === 'spotify') {
            void apiJson('/api/music/spotify/playlist?id=' + encodeURIComponent(state.collection.id), {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ name: nextTitle }),
            }).then(() => {
              state.collection = { ...state.collection, title: nextTitle };
              const playlist = state.providerPlaylists.find((item) => item.id === state.collection.id);
              if (playlist) playlist.title = nextTitle;
              renderCollection(state.collection);
              showStatus('Spotify playlist updated.');
            }).catch((error) => showStatus(String(error?.message || 'Could not update this Spotify playlist.'), true));
          } else {
            state.collection = { ...state.collection, title: nextTitle };
            renderCollection(state.collection);
            showStatus('Playlist name changed in this browser. This provider does not support editing from HSoCrack.');
          }
        }
        return;
      }
      if (target.matches('[data-music-artist]')) {
        const name = target.dataset.musicArtist || '';
        const artistId = target.dataset.musicArtistId || '';
        const provider = target.dataset.musicProvider || state.collection?.provider || state.artist?.provider || '';
        if (artistId && provider === 'spotify') {
          void apiJson('/api/music/spotify/artist?id=' + encodeURIComponent(artistId))
            .then((payload) => renderArtist(payload.artist))
            .catch((error) => showStatus(String(error?.message || 'Could not open this Spotify artist.'), true));
        } else if (artistId && provider === 'apple') {
          const music = window.MusicKit?.getInstance?.();
          if (!music?.isAuthorized) { showStatus('Reconnect Apple Music to open this artist.', true); return; }
          void music.api.artist(artistId).then(async (payload) => {
            const artist = musicKitResourceItems(payload)[0];
            if (!artist) throw new Error('APPLE_MUSIC_ARTIST_UNAVAILABLE');
            const relation = await music.api.artistRelationship(artistId, 'albums');
            const albums = musicKitResourceItems(relation);
            renderArtist({
              id: artistId,
              name: String(artist.attributes?.name || name),
              image: String(artist.attributes?.artwork?.url || '').replace('{w}', '800').replace('{h}', '800'),
              externalUrl: String(artist.attributes?.url || ''),
              provider: 'apple',
              albums: albums.map((album) => ({
                id: String(album.id),
                title: String(album.attributes?.name || 'Album'),
                type: String(album.attributes?.isSingle ? 'ep' : 'album'),
                artworkUrl: String(album.attributes?.artwork?.url || '').replace('{w}', '600').replace('{h}', '600'),
                releaseDate: String(album.attributes?.releaseDate || ''),
                externalUrl: String(album.attributes?.url || ''),
                provider: 'apple',
              })),
            });
          }).catch((error) => showStatus(String(error?.message || 'Could not open this Apple Music artist.'), true));
        } else {
          renderArtist({ name, provider });
          showStatus('Artist profile opened. Connect the matching music service to load the full artist catalogue.');
        }
        return;
      }
      if (target.matches('[data-play-recent]')) {
        const recent = state.library.recentlyPlayed[Number(target.dataset.playRecent)];
        if (recent && typeof recent === 'object') {
          state.queue = [recent];
          playQueue(0);
        } else showStatus('Connect the provider that supplied this recent track to play it again.');
        return;
      }
      if (target.matches('[data-play-provider-recent]')) {
        const recent = state.providerRecentlyPlayed[Number(target.dataset.playProviderRecent)];
        if (recent) {
          state.queue = [recent];
          playQueue(0);
        }
        return;
      }
      if (target.matches('[data-play-recommendation]')) {
        const recommended = state.providerRecommendations[Number(target.dataset.playRecommendation)];
        if (recommended) {
          state.queue = [recommended];
          playQueue(0);
        }
        return;
      }
      if (target.matches('[data-open-recommendation]')) {
        const recommended = state.providerRecommendations[Number(target.dataset.openRecommendation)];
        if (recommended) {
          state.searchResults = [recommended];
          void openSearchResult(0, recommended.type);
        }
        return;
      }
      if (target.matches('[data-play-library-track]')) {
        const track = state.providerLibraryTracks[Number(target.dataset.playLibraryTrack)];
        if (track) {
          state.queue = [track];
          playQueue(0);
        }
        return;
      }
      if (target.matches('[data-open-library-album]')) {
        const album = state.providerLibraryAlbums[Number(target.dataset.openLibraryAlbum)];
        if (album) {
          state.searchResults = [album];
          void openSearchResult(0, 'album');
        }
        return;
      }
      if (target.matches('[data-open-library-artist]')) {
        const artist = state.providerLibraryArtists[Number(target.dataset.openLibraryArtist)];
        if (artist) {
          state.searchResults = [artist];
          void openSearchResult(0, 'artist');
        }
        return;
      }
      if (target.matches('[data-play-featured]')) {
        const featured = state.providerRecommendations[0] || state.providerPlaylists[0] || state.providerRecentlyPlayed[0];
        if (featured?.type === 'playlist') {
          state.providerPlaylists = [featured];
          void openProviderPlaylist(0);
        } else if (featured) {
          state.queue = [featured];
          playQueue(0);
        } else {
          connectServices();
        }
        return;
      }
      if (target.matches('[data-open-provider-playlist]')) {
        void openProviderPlaylist(target.dataset.openProviderPlaylist);
        return;
      }
      if (target.matches('[data-open-search-track]')) {
        void openSearchResult(target.dataset.openSearchTrack, 'track');
        return;
      }
      if (target.matches('[data-open-search-album]')) {
        void openSearchResult(target.dataset.openSearchAlbum, 'album');
        return;
      }
      if (target.matches('[data-open-search-artist]')) {
        void openSearchResult(target.dataset.openSearchArtist, 'artist');
        return;
      }
      if (target.matches('[data-open-search-playlist]')) {
        void openSearchResult(target.dataset.openSearchPlaylist, 'playlist');
        return;
      }
      if (target.matches('[data-open-playlist]')) {
        const playlist = state.library.playlists[Number(target.dataset.openPlaylist)];
        if (playlist) renderCollection({ ...playlist, type: 'playlist', tracks: Array.isArray(playlist.tracks) ? playlist.tracks : [] });
        return;
      }
      if (target.matches('[data-open-artist-album]')) {
        const album = state.artist?.albums?.[Number(target.dataset.openArtistAlbum)];
        if (album?.provider === 'spotify') {
          void apiJson('/api/music/spotify/album?id=' + encodeURIComponent(album.id))
            .then((payload) => renderCollection(payload.collection))
            .catch((error) => showStatus(String(error?.message || 'Could not load this album.'), true));
        } else if (album?.provider === 'apple') {
          const music = window.MusicKit?.getInstance?.();
          if (!music?.isAuthorized) { showStatus('Reconnect Apple Music to open this album.', true); return; }
          void music.api.album(album.id).then(async (payload) => {
            const item = musicKitResourceItems(payload)[0];
            if (!item) throw new Error('APPLE_MUSIC_ALBUM_UNAVAILABLE');
            const relationship = await music.api.albumRelationship(album.id, 'tracks');
            const tracks = musicKitResourceItems(relationship);
            renderCollection({
              ...album,
              artist: {
                name: state.artist.name,
                id: state.artist.id || '',
                avatarUrl: state.artist.image || '',
              },
              artistAvatar: state.artist.image || '',
              tracks: tracks.map((track) => ({
                id: String(track.id), appleCatalogId: String(track.id), provider: 'apple',
                title: String(track.attributes?.name || 'Untitled track'),
                artist: String(track.attributes?.artistName || state.artist.name),
                artworkUrl: String(track.attributes?.artwork?.url || album.artworkUrl || '').replace('{w}', '160').replace('{h}', '160'),
                durationSeconds: Math.max(0, Math.floor((Number(track.attributes?.durationInMillis) || 0) / 1000)),
                externalUrl: String(track.attributes?.url || ''),
              })),
            });
          }).catch((error) => showStatus(String(error?.message || 'Could not load this album.'), true));
        } else if (album) {
          renderCollection({ ...album, type: album.type || 'album', artist: state.artist.name, tracks: [] });
        }
        return;
      }
      if (target.matches('[data-expand-player]')) {
        state.expanded = true;
        if (state.currentTrack?.provider === 'youtube' && state.youtubePlayer && expanded.querySelector('#hso-youtube-player')) {
          expanded.hidden = false;
          expanded.setAttribute('aria-hidden', 'false');
          return;
        }
        renderExpandedPlayer();
        expanded.hidden = false;
        expanded.setAttribute('aria-hidden', 'false');
        return;
      }
      if (target.matches('[data-close-expanded]')) {
        state.expanded = false;
        expanded.hidden = true;
        expanded.setAttribute('aria-hidden', 'true');
        return;
      }
      if (target.matches('[data-expanded-play], [data-player-play]')) {
        if (state.currentTrack?.provider === 'spotify') {
          void toggleSpotifyPlayback();
        } else if (state.currentTrack?.provider === 'apple') {
          const privatePlayer = window.HSoApplePrivatePlayer;
          if (privatePlayer?.state && state.currentTrack?.provider === 'apple') {
            if (state.isPlaying) privatePlayer.pause();
            else void privatePlayer.resume().catch(error => showStatus(String(error?.message || 'Apple playback could not resume.'), true));
          } else {
            const music = window.MusicKit?.getInstance?.();
            if (state.isPlaying) void music?.player?.pause?.();
            else void music?.player?.play?.();
          }
        } else if (state.currentTrack?.provider === 'youtube' && state.youtubePlayer) {
          if (state.isPlaying) state.youtubePlayer.pauseVideo();
          else state.youtubePlayer.playVideo();
        } else {
          showStatus('Choose a track from a connected playback provider first.', true);
        }
        return;
      }
      if (target.matches('[data-player-more]')) {
        state.playerMenuOpen = !state.playerMenuOpen;
        renderMiniPlayer();
        return;
      }
      if (target.matches('[data-player-lyrics]')) {
        state.playerMenuOpen = false;
        renderMiniPlayer();
        void openLyrics();
        return;
      }
      if (target.matches('[data-close-lyrics]')) {
        state.lyricsOpen = false;
        renderLyricsPanel();
        return;
      }
      if (target.matches('[data-player-audio]')) {
        state.playerMenuOpen = false;
        document.querySelector('#manage-account-trigger')?.click();
        window.setTimeout(() => document.querySelector('[data-account-tab="audio"]')?.click(), 120);
        return;
      }
      if (target.matches('[data-player-shuffle]')) {
        state.shuffle = !state.shuffle;
        updatePlayer();
        if (state.currentTrack?.provider === 'spotify') void setSpotifyPlaybackMode('shuffle', state.shuffle);
        else if (state.currentTrack?.provider === 'apple') {
          try { window.MusicKit?.getInstance?.().player && (window.MusicKit.getInstance().player.shuffle = state.shuffle); }
          catch { showStatus('Shuffle is not available for this Apple Music session.', true); }
        }
        showStatus(state.shuffle ? 'Shuffle is on.' : 'Shuffle is off.');
        return;
      }
      if (target.matches('[data-player-repeat]')) {
        state.repeat = state.repeat === 'off' ? 'all' : state.repeat === 'all' ? 'one' : 'off';
        updatePlayer();
        if (state.currentTrack?.provider === 'spotify') {
          void setSpotifyPlaybackMode('repeat', state.repeat === 'all' ? 'context' : state.repeat === 'one' ? 'track' : 'off');
        }
        showStatus('Repeat: ' + state.repeat + '.');
        return;
      }
      if (target.matches('[data-player-prev], [data-expanded-prev]')) {
        if (state.currentTrack?.provider === 'spotify' && state.spotifyPlayer) void state.spotifyPlayer.previousTrack();
        else if (state.currentTrack?.provider === 'apple') void window.MusicKit?.getInstance?.().player?.skipToPreviousItem?.();
        else if (state.currentTrack?.provider === 'youtube' && state.queue.length) playQueue(Math.max(0, state.queueIndex - 1));
        else if (state.queue.length) playQueue(Math.max(0, state.queueIndex - 1));
        else showStatus('There is no previous track.');
        return;
      }
      if (target.matches('[data-player-next], [data-expanded-next]')) {
        if (state.currentTrack?.provider === 'spotify' && state.spotifyPlayer) void state.spotifyPlayer.nextTrack();
        else if (state.currentTrack?.provider === 'apple') void window.MusicKit?.getInstance?.().player?.skipToNextItem?.();
        else if (state.currentTrack?.provider === 'youtube' && state.queue.length) playQueue(Math.min(state.queue.length - 1, state.queueIndex + 1));
        else if (state.queue.length) playQueue(Math.min(state.queue.length - 1, state.queueIndex + 1));
        else showStatus('There is no next track.');
      }
    });


    const search = root.querySelector('[data-music-search]');
    search?.addEventListener('submit', (event) => {
      event.preventDefault();
      state.query = String(new FormData(search).get('q') || '').trim();
      state.route = 'search';
      state.collection = null;
      state.artist = null;
      render();
      void searchProvider(state.query);
    });

    mini?.addEventListener('input', (event) => {
      if (!event.target.matches('[data-player-timeline]')) return;
      state.seek = Math.max(0, Number(event.target.value) || 0);
      mini.classList.add('is-seeking');
      updatePlayer();
    });
    mini?.addEventListener('change', () => {
      mini.classList.remove('is-seeking');
      if (state.currentTrack?.provider === 'spotify' && state.spotifyPlayer) {
        void state.spotifyPlayer.seek(Math.max(0, state.seek) * 1000);
      } else if (state.currentTrack?.provider === 'apple') {
        const privatePlayer = window.HSoApplePrivatePlayer;
        if (privatePlayer?.seek) privatePlayer.seek(state.seek);
        else {
          const player = window.MusicKit?.getInstance?.().player;
          if (player?.seekToTime) void player.seekToTime(state.seek);
        }
      } else if (state.currentTrack?.provider === 'youtube' && state.youtubePlayer) {
        state.youtubePlayer.seekTo(state.seek, true);
      }
    });
  }

  function render() {
    if (!content) return;
    const route = state.route;
    if (['home', 'new', 'library', 'playlists'].includes(route) &&
        (!state.providerLoaded.all || (route === 'library' && !state.appleLibraryLoaded))) {
      void loadProviderData(state.providerLoaded.all);
    }
    if (state.collection) {
      renderCollection(state.collection);
    } else if (state.artist) {
      renderArtist(state.artist);
    } else if (route === 'home') {
      content.innerHTML = renderHome();
    } else {
      content.innerHTML = renderLanding(route);
    }
    root.querySelectorAll('[data-music-route]').forEach((button) => {
      if (button.dataset.musicRoute === route) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    if (statusRoot) statusRoot.textContent = state.status;
    renderMiniPlayer();
  }

  root.innerHTML = '<div class="hso-music-layout"><aside class="hso-music-sidebar" aria-label="Music navigation">' +
    '<form class="hso-music-search" data-music-search role="search"><span aria-hidden="true">⌕</span>' +
    '<input name="q" type="search" placeholder="Search music" aria-label="Search music"></form>' +
    '<ul class="hso-music-nav-group"><li><button class="hso-music-nav-item" type="button" data-music-route="home" aria-current="page"><span class="hso-music-nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/></svg></span><span>Home</span></button></li>' +
    '<li><button class="hso-music-nav-item" type="button" data-music-route="new"><span class="hso-music-nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m12 3 1.7 6.3L20 11l-6.3 1.7L12 19l-1.7-6.3L4 11l6.3-1.7L12 3Z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z"/></svg></span><span>New</span></button></li>' +
    '<li><button class="hso-music-nav-item" type="button" data-music-route="radio"><span class="hso-music-nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2.6"/><path d="M5.6 5.6a9 9 0 0 0 0 12.8m12.8 0a9 9 0 0 0 0-12.8M2.8 2.8a13 13 0 0 0 0 18.4m18.4 0a13 13 0 0 0 0-18.4"/></svg></span><span>Radio</span></button></li></ul>' +
    '<ul class="hso-music-nav-group"><li class="hso-music-nav-label">Your Library</li>' +
    '<li><button class="hso-music-nav-item" type="button" data-music-route="library"><span class="hso-music-nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v18H6.5A2.5 2.5 0 0 0 4 22V4.5Z"/><path d="M4 5h16M8 9h8M8 13h8"/></svg></span><span>Library</span></button></li>' +
    '<li><button class="hso-music-nav-item" type="button" data-music-route="pins"><span class="hso-music-nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m8 3 8 0 1 5-2 2v3l3 3v2H6v-2l3-3v-3L7 8l1-5Z"/><path d="M12 18v3"/></svg></span><span>Pins</span></button></li>' +
    '<li><button class="hso-music-nav-item" type="button" data-music-route="playlists"><span class="hso-music-nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 5h16M4 10h16M4 15h10M4 20h10"/><path d="M18 15v6l2-1"/></svg></span><span>Playlists</span></button></li></ul>' +
    '<p id="hso-music-status" class="hso-status-line" role="status" aria-live="polite"></p></aside>' +
    '<section class="hso-music-content" id="hso-music-content" aria-live="polite"></section></div>' +
    '<section class="hso-music-player" id="hso-music-mini-player" aria-label="Music player"></section>' +
    '<section class="hso-music-expanded" id="hso-music-expanded-player" role="dialog" aria-modal="true" aria-label="Expanded music player" hidden aria-hidden="true"></section>' +
    '<section class="hso-music-lyrics-panel" id="hso-music-lyrics-panel" role="dialog" aria-modal="true" aria-label="Synchronized lyrics" hidden aria-hidden="true"></section>';

  // These nodes are created by the shell above, so query them only after insertion.
  content = root.querySelector('#hso-music-content');
  mini = root.querySelector('#hso-music-mini-player');
  expanded = root.querySelector('#hso-music-expanded-player');
  statusRoot = root.querySelector('#hso-music-status');

  try {
    const savedAlgorithm = localStorage.getItem('hsocrack:music-algorithm:v1');
    if (['youtube-music', 'spotify', 'apple-music'].includes(savedAlgorithm)) state.algorithm = savedAlgorithm;
  } catch {}

  bindEvents();
  render();

  window.addEventListener('hso:music-provider-changed', (event) => {
    const next = ['youtube-music', 'spotify', 'apple-music'].includes(event.detail?.provider)
      ? event.detail.provider : '';
    if (!next) return;
    const changed = state.algorithm !== next;
    state.algorithm = next;
    try { localStorage.setItem('hsocrack:music-algorithm:v1', next); } catch {}
    if (changed) {
      state.providerLoaded.all = false;
      state.appleLibraryLoaded = false;
      void loadProviderData(true);
      if (state.route === 'search' && state.query) void searchProvider(state.query);
    }
  });

  window.addEventListener('hso:music-connections-changed', () => {
    state.providerLoaded.all = false;
    state.appleLibraryLoaded = false;
    void loadProviderData(true);
  });

  window.addEventListener('hso:apple-private-state', (event) => {
    if (state.currentTrack?.provider !== 'apple') return;
    const detail = event.detail || {};
    state.seek = Math.max(0, Number(detail.currentTime) || 0);
    const duration = Math.max(0, Number(detail.duration) || 0);
    if (duration > 0) state.currentTrack.durationSeconds = duration;
    state.isPlaying = !detail.paused && !detail.ended;
    updatePlayer();
  });

  window.addEventListener('hso:apple-private-ended', () => {
    if (state.currentTrack?.provider !== 'apple' || !state.queue.length) return;
    if (state.repeat === 'one') {
      void window.HSoApplePrivatePlayer?.play(state.currentTrack).catch(error =>
        showStatus(String(error?.message || 'Apple Music could not repeat this track.'), true));
      return;
    }
    let nextIndex = state.queueIndex + 1;
    if (state.shuffle && state.queue.length > 1) {
      const choices = state.queue.map((_, index) => index).filter(index => index !== state.queueIndex);
      nextIndex = choices[Math.floor(Math.random() * choices.length)];
    }
    if (nextIndex >= state.queue.length && state.repeat === 'all') nextIndex = 0;
    if (nextIndex >= 0 && nextIndex < state.queue.length) playQueue(nextIndex);
    else { state.isPlaying = false; updatePlayer(); }
  });

  window.addEventListener('hso:audio-settings-changed', (event) => {
    const next = event.detail && typeof event.detail === 'object' ? event.detail : {};
    state.settings.quality = ['high-quality', 'lossless', 'hi-res-lossless', 'dolby-atmos'].includes(next.quality)
      ? next.quality : 'high-quality';
    updatePlayer();
  });

  window.HSoMusic = Object.freeze({
    activate() { renderMiniPlayer(); },
    setQuality(quality) {
      if (!['high-quality', 'lossless', 'hi-res-lossless', 'dolby-atmos'].includes(quality)) return;
      state.settings.quality = quality;
      updatePlayer();
    },
    openCollection(collection) {
      if (!collection || typeof collection !== 'object') return;
      state.collection = collection;
      state.artist = null;
      state.route = 'collection';
      if (window.HSoCrackPages?.current() !== 'music') window.HSoCrackPages?.set('music');
      render();
    },
    openArtist(artist) {
      if (!artist || typeof artist !== 'object') return;
      state.artist = artist;
      state.collection = null;
      state.route = 'artist';
      if (window.HSoCrackPages?.current() !== 'music') window.HSoCrackPages?.set('music');
      render();
    },
    addProviderData(collections) {
      window.dispatchEvent(new CustomEvent('hso:music-catalog-loaded', { detail: { collections } }));
    },
    getState() {
      return {
        route: state.route,
        currentTrack: state.currentTrack,
        shuffle: state.shuffle,
        repeat: state.repeat,
        library: state.library,
      };
    },
  });
}