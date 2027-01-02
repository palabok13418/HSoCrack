const panel = document.getElementById('account-panel-audio');
if (panel) {
  const endpoint = '/api/audio/settings';
  const bands = [
    { label: '10 Hz', frequency: 10 },
    { label: '100 Hz', frequency: 100 },
    { label: '1 kHz', frequency: 1000 },
    { label: '5 kHz', frequency: 5000 },
    { label: '10 kHz', frequency: 10000 },
  ];
  const defaultLyrics = [
    'Apple Music', 'lrc.red', 'PaxSenix', 'BiniLyrics', 'BetterLyrics Portato',
    'BetterLyrics', 'LyricsPlus', 'Unison', 'AMLL TTML DB', 'Zarz', 'LastWave',
    'KuGou', 'LRCLIB (LYRICSFILE FORMAT)', 'YouTube Music', 'Spotify', 'Genius',
  ];
  const defaults = {
    quality: 'high-quality',
    autoMixEnabled: true,
    autoMixAdaptive: true,
    eq: [0, 0, 0, 0, 0],
    normalize: false,
    gapless: true,
    crossfadeSeconds: 0,
    lyricProviders: [...defaultLyrics],
  };
  let settings = structuredClone(defaults);
  let connectedMusicProviders = { youtube: false, spotify: false, apple: false };
  const musicProviderOptions = [
    { value: 'youtube-music', key: 'youtube', label: 'YouTube Music' },
    { value: 'spotify', key: 'spotify', label: 'Spotify' },
    { value: 'apple-music', key: 'apple', label: 'Apple Music' },
  ];
  let loading = false;
  let saving = false;
  let status = '';
  let saveTimer = null;

  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);

  function normalize(value) {
    const input = value && typeof value === 'object' ? value : {};
    const eq = Array.isArray(input.eq) ? input.eq : defaults.eq;
    const lyricProviders = Array.isArray(input.lyricProviders) ? input.lyricProviders : defaults.lyricProviders;
    return {
      quality: ['high-quality', 'lossless', 'hi-res-lossless', 'dolby-atmos'].includes(input.quality)
        ? input.quality : defaults.quality,
      autoMixEnabled: input.autoMixEnabled !== false,
      autoMixAdaptive: input.autoMixAdaptive !== false,
      eq: defaults.eq.map((_, index) => Math.max(-12, Math.min(12, Math.round(Number(eq[index]) || 0)))),
      normalize: input.normalize === true,
      gapless: input.gapless !== false,
      crossfadeSeconds: Math.max(0, Math.min(12, Math.round(Number(input.crossfadeSeconds) || 0))),
      lyricProviders: defaultLyrics.filter((name) => lyricProviders.includes(name)),
    };
  }

  function setStatus(message, error = false) {
    status = String(message || '');
    const node = panel.querySelector('#hso-audio-status');
    if (node) {
      node.textContent = status;
      node.dataset.state = error ? 'error' : 'info';
    }
  }

  function availableMusicProviders() {
    return musicProviderOptions.filter((provider) => connectedMusicProviders[provider.key]);
  }

  function renderMusicSourcePicker() {
    const providers = availableMusicProviders();
    if (!providers.length) return '';
    let selected = '';
    try { selected = localStorage.getItem('hsocrack:music-algorithm:v1') || ''; } catch {}
    if (!providers.some((provider) => provider.value === selected)) selected = providers[0].value;
    try { localStorage.setItem('hsocrack:music-algorithm:v1', selected); } catch {}
    return '<section class="hso-audio-group hso-audio-source-group"><h4>Audio source</h4>' +
      '<p>Choose which of your linked music accounts supplies playback and catalogue results.</p>' +
      '<div class="hso-audio-setting-row"><span><strong>Listening source</strong><small>Only linked providers appear here.</small></span>' +
      '<select id="hso-audio-provider-source" data-audio-provider>' +
      providers.map((provider) => '<option value="' + esc(provider.value) + '"' +
        (provider.value === selected ? ' selected' : '') + '>' + esc(provider.label) + '</option>').join('') +
      '</select></div></section>';
  }

  function syncMusicSourcePicker() {
    const wrapper = panel.querySelector('#hso-audio-provider-source-wrap');
    if (wrapper) wrapper.innerHTML = renderMusicSourcePicker();
  }

  async function refreshMusicProviders() {
    try {
      const response = await fetch('/api/music/connections', {
        credentials: 'same-origin', cache: 'no-store', headers: { accept: 'application/json' },
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.ok) throw new Error('MUSIC_CONNECTIONS_UNAVAILABLE');
      const providers = payload.providers || {};
      connectedMusicProviders = {
        youtube: Boolean(providers.youtube?.connected),
        spotify: Boolean(providers.spotify?.connected),
        apple: false,
      };
    } catch {
      connectedMusicProviders = { youtube: false, spotify: false, apple: false };
    }
    try { connectedMusicProviders.apple = localStorage.getItem('hsocrack:apple-music-authorized:v1') === 'true'; } catch {}
    syncMusicSourcePicker();
    const select = panel.querySelector('[data-audio-provider]');
    if (select && select.value) {
      let stored = '';
      try { stored = localStorage.getItem('hsocrack:music-algorithm:v1') || ''; } catch {}
      if (stored !== select.value) {
        try { localStorage.setItem('hsocrack:music-algorithm:v1', select.value); } catch {}
        window.dispatchEvent(new CustomEvent('hso:music-provider-changed', { detail: { provider: select.value } }));
      }
    }
  }

  function pointY(value) {
    return 94 - ((Number(value) + 12) / 24) * 80;
  }

  function drawGraph() {
    const polyline = panel.querySelector('#hso-eq-line');
    const points = panel.querySelector('#hso-eq-points');
    const labels = panel.querySelector('#hso-eq-labels');
    if (!polyline || !points || !labels) return;
    const xs = [34, 119, 204, 289, 374];
    const coordinate = settings.eq.map((value, index) => xs[index] + ',' + pointY(value));
    polyline.setAttribute('points', coordinate.join(' '));
    points.innerHTML = coordinate.map((value) => {
      const [x, y] = value.split(',');
      return '<circle cx="' + x + '" cy="' + y + '" r="5.5" />';
    }).join('');
    labels.innerHTML = bands.map((band, index) =>
      '<text x="' + xs[index] + '" y="119" text-anchor="middle">' + esc(band.label) + '</text>'
    ).join('');
    panel.querySelectorAll('[data-eq-band]').forEach((input) => {
      const index = Number(input.dataset.eqBand);
      input.value = String(settings.eq[index]);
      const output = panel.querySelector('[data-eq-output="' + index + '"]');
      if (output) output.textContent = (settings.eq[index] > 0 ? '+' : '') + settings.eq[index] + ' dB';
    });
  }

  function render() {
    panel.innerHTML = '<h3 class="account-section-heading">Audio</h3>' +
      '<p class="account-section-description">Set saved playback preferences, AutoMix behavior, equalizer values, and lyrics-provider order. Actual audio processing depends on the active playback source.</p>' +
      '<div id="hso-audio-provider-source-wrap">' + renderMusicSourcePicker() + '</div>' +
      '<div class="hso-audio-panel">' +
      '<section class="hso-audio-group"><h4>Playback quality</h4><p>The available formats depend on the connected service, track master, device, and provider playback support.</p>' +
      '<div class="hso-audio-setting-row"><span><strong>Preferred quality</strong><small>Use the highest format your source can actually provide.</small></span>' +
      '<select id="hso-audio-quality"><option value="high-quality">High Quality</option><option value="lossless">Lossless</option><option value="hi-res-lossless">Hi-Res Lossless</option><option value="dolby-atmos">Dolby Atmos</option></select></div></section>' +
      '<section class="hso-audio-group"><h4>AutoMix</h4><p>The ONNX AutoMix engine currently runs on the HSoCrack backend for supported addon/Discord audio sources. Protected Spotify, Apple Music, and YouTube SDK streams cannot be processed by that engine yet.</p>' +
      '<div class="hso-audio-setting-row"><span><strong>Enable AutoMix for supported sources</strong><small>Save your per-account preference for a compatible web playback adapter. This does not change the Discord bot&#39;s server-level AutoMix setting.</small></span><input id="hso-audio-automix" type="checkbox"></div>' +
      '<div class="hso-audio-setting-row"><span><strong>Adaptive backend budget</strong><small>Rechecks the AutoMix host&#39;s CPU and memory before each transition and adjusts ONNX threads when needed. It does not use browser-device resources.</small></span><input id="hso-audio-adaptive" type="checkbox"></div></section>' +
      '<section class="hso-audio-group"><h4>5-point equalizer</h4><p>Five adjustable frequency anchors from 10 Hz to 10 kHz. The curve is a visual preview of the requested EQ; a provider playback engine must apply it to audio.</p>' +
      '<svg class="hso-eq-graph" viewBox="0 0 408 130" role="img" aria-label="Five point equalizer graph">' +
      '<g class="hso-eq-grid"><path d="M34 14H374M34 34H374M34 54H374M34 74H374M34 94H374" />' +
      '<path d="M34 14V94M119 14V94M204 14V94M289 14V94M374 14V94" /></g>' +
      '<polyline id="hso-eq-line" points="34,54 119,54 204,54 289,54 374,54" />' +
      '<g id="hso-eq-points"></g><g id="hso-eq-labels"></g></svg>' +
      '<div class="hso-eq-controls">' + bands.map((band, index) =>
        '<div class="hso-eq-band"><label for="hso-eq-' + index + '">' + esc(band.label) + '</label>' +
        '<output data-eq-output="' + index + '">0 dB</output>' +
        '<input id="hso-eq-' + index + '" data-eq-band="' + index + '" type="range" min="-12" max="12" step="1" value="0" aria-label="' + esc(band.label) + ' gain"></div>'
      ).join('') + '</div></section>' +
      '<section class="hso-audio-group"><h4>Advanced playback</h4>' +
      '<div class="hso-audio-setting-row"><span><strong>Volume normalization</strong><small>Reduce perceived loudness differences between tracks when supported.</small></span><input id="hso-audio-normalize" type="checkbox"></div>' +
      '<div class="hso-audio-setting-row"><span><strong>Gapless playback</strong><small>Skip silence between consecutive tracks when the source supports it.</small></span><input id="hso-audio-gapless" type="checkbox"></div>' +
      '<div class="hso-audio-setting-row"><span><strong>Crossfade duration</strong><small>Saved crossfade preference. It is applied only by a playback adapter that supports audio mixing.</small></span><select id="hso-audio-crossfade">' +
      [0, 2, 3, 4, 5, 6, 8, 10, 12].map((value) => '<option value="' + value + '">' + (value ? value + ' seconds' : 'Off') + '</option>').join('') +
      '</select></div></section>' +
      '<section class="hso-audio-group"><h4>Lyrics provider order</h4><p>This order is used for synchronized lyrics. Public TTML sources can work without linking Apple Music; unavailable providers are skipped automatically.</p>' +
      '<ol class="hso-lyrics-provider-list">' + defaultLyrics.map((name, index) =>
        '<li><span>' + esc(name) + '</span><span class="hso-lyrics-provider-actions">' +
        '<button type="button" data-lyric-up="' + index + '" aria-label="Move ' + esc(name) + ' up" title="Move up" ' + (index === 0 ? 'disabled' : '') + '>↑</button>' +
        '<button type="button" data-lyric-down="' + index + '" aria-label="Move ' + esc(name) + ' down" title="Move down" ' + (index === defaultLyrics.length - 1 ? 'disabled' : '') + '>↓</button>' +
        '</span></li>'
      ).join('') + '</ol></section>' +
      '<div class="hso-audio-save-row"><p id="hso-audio-status" class="hso-audio-status" role="status" aria-live="polite"></p>' +
      '<button class="grades-button primary" id="hso-audio-save" type="button">Save Audio settings</button></div></div>';
    syncControls();
  }

  function syncControls() {
    const set = (id, value) => { const node = panel.querySelector('#' + id); if (node) node.value = String(value); };
    const check = (id, value) => { const node = panel.querySelector('#' + id); if (node) node.checked = Boolean(value); };
    set('hso-audio-quality', settings.quality);
    check('hso-audio-automix', settings.autoMixEnabled);
    check('hso-audio-adaptive', settings.autoMixAdaptive);
    check('hso-audio-normalize', settings.normalize);
    check('hso-audio-gapless', settings.gapless);
    set('hso-audio-crossfade', settings.crossfadeSeconds);
    drawGraph();
    const order = panel.querySelector('.hso-lyrics-provider-list');
    if (order) {
      order.innerHTML = settings.lyricProviders.map((name, index) =>
        '<li><span>' + esc(name) + '</span><span class="hso-lyrics-provider-actions">' +
        '<button type="button" data-lyric-up="' + index + '" aria-label="Move ' + esc(name) + ' up" ' +
        (index === 0 ? 'disabled' : '') + '>↑</button><button type="button" data-lyric-down="' + index +
        '" aria-label="Move ' + esc(name) + ' down" ' +
        (index === settings.lyricProviders.length - 1 ? 'disabled' : '') + '>↓</button></span></li>'
      ).join('');
    }
  }

  function collect() {
    settings = normalize({
      quality: panel.querySelector('#hso-audio-quality')?.value,
      autoMixEnabled: panel.querySelector('#hso-audio-automix')?.checked,
      autoMixAdaptive: panel.querySelector('#hso-audio-adaptive')?.checked,
      eq: [...panel.querySelectorAll('[data-eq-band]')].map((node) => Number(node.value)),
      normalize: panel.querySelector('#hso-audio-normalize')?.checked,
      gapless: panel.querySelector('#hso-audio-gapless')?.checked,
      crossfadeSeconds: panel.querySelector('#hso-audio-crossfade')?.value,
      lyricProviders: settings.lyricProviders,
    });
  }

  function scheduleSave() {
    collect();
    if (saveTimer !== null) window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      saveTimer = null;
      void save();
    }, 1000);
    window.dispatchEvent(new CustomEvent('hso:audio-settings-changed', { detail: settings }));
  }

  async function load() {
    if (loading) return;
    loading = true;
    try {
      const response = await fetch(endpoint, { credentials: 'same-origin', cache: 'no-store', headers: { accept: 'application/json' } });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'AUDIO_SETTINGS_UNAVAILABLE');
      settings = normalize(payload.settings);
      setStatus('Audio preferences loaded.');
    } catch {
      settings = normalize(defaults);
      setStatus('Using default Audio settings until the account service is available.', true);
    } finally {
      loading = false;
      render();
      window.dispatchEvent(new CustomEvent('hso:audio-settings-changed', { detail: settings }));
    }
  }

  async function save() {
    if (saving) return;
    saving = true;
    const button = panel.querySelector('#hso-audio-save');
    if (button) button.disabled = true;
    try {
      const response = await fetch(endpoint, {
        method: 'PUT',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { accept: 'application/json', 'content-type': 'application/json' },
        body: JSON.stringify({ settings }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'AUDIO_SETTINGS_SAVE_FAILED');
      settings = normalize(payload.settings);
      setStatus('Audio settings saved to your HSoCrack account.');
      window.dispatchEvent(new CustomEvent('hso:audio-settings-changed', { detail: settings }));
    } catch {
      setStatus('Could not save Audio settings. Please try again.', true);
    } finally {
      saving = false;
      if (button) button.disabled = false;
    }
  }

  panel.addEventListener('input', (event) => {
    if (event.target?.matches('[data-eq-band]')) {
      collect();
      drawGraph();
      scheduleSave();
    }
  });
  panel.addEventListener('change', (event) => {
    if (event.target?.matches('[data-audio-provider]')) {
      const provider = event.target.value;
      if (!musicProviderOptions.some((item) => item.value === provider && connectedMusicProviders[item.key])) return;
      const label = musicProviderOptions.find((item) => item.value === provider)?.label || 'Music provider';
      try { localStorage.setItem('hsocrack:music-algorithm:v1', provider); } catch {}
      setStatus('Music source set to ' + label + '.');
      window.dispatchEvent(new CustomEvent('hso:music-provider-changed', { detail: { provider } }));
      return;
    }
    if (!event.target?.matches('input, select')) return;
    collect();
    scheduleSave();
  });
  panel.addEventListener('click', (event) => {
    const up = event.target?.closest?.('[data-lyric-up]');
    const down = event.target?.closest?.('[data-lyric-down]');
    if (up || down) {
      const from = Number((up || down).dataset.lyricUp ?? (up || down).dataset.lyricDown);
      const to = from + (up ? -1 : 1);
      if (from < 0 || to < 0 || to >= settings.lyricProviders.length) return;
      collect();
      const [item] = settings.lyricProviders.splice(from, 1);
      settings.lyricProviders.splice(to, 0, item);
      syncControls();
      scheduleSave();
      return;
    }
    if (event.target?.closest?.('#hso-audio-save')) {
      if (saveTimer !== null) window.clearTimeout(saveTimer);
      saveTimer = null;
      collect();
      void save();
    }
  });

  window.addEventListener('hso:music-connections-changed', () => { void refreshMusicProviders(); });
  window.addEventListener('hso:music-provider-changed', (event) => {
    const select = panel.querySelector('[data-audio-provider]');
    if (select && [...select.options].some((option) => option.value === event.detail?.provider)) {
      select.value = event.detail.provider;
    }
  });
  void refreshMusicProviders();
  load();
}