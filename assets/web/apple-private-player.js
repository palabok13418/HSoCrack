const API_PATH = '/api/music/apple/private-playback';
let mediaKeysPromise = null;
let audioElement = null;
let activeTrackId = '';
let encryptedHandlerInstalled = false;
const sessions = new Map();

function emit() {
  const audio = audioElement;
  const detail = {
    currentTime: Math.max(0, Number(audio?.currentTime) || 0),
    duration: Math.max(0, Number(audio?.duration) || 0),
    paused: Boolean(!audio || audio.paused),
    ended: Boolean(audio?.ended),
    volume: Math.max(0, Math.min(1, Number(audio?.volume) || 0)),
    trackId: activeTrackId,
  };
  window.dispatchEvent(new CustomEvent('hso:apple-private-state', { detail }));
  return detail;
}

async function api(action, body) {
  const url = API_PATH + (action ? '?action=' + encodeURIComponent(action) : '');
  const response = await fetch(url, {
    method: body ? 'POST' : 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: body
      ? { accept: 'application/json', 'content-type': 'application/json' }
      : { accept: 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.ok) {
    const error = new Error(payload.error || 'APPLE_PRIVATE_PLAYBACK_UNAVAILABLE');
    error.status = response.status;
    throw error;
  }
  return payload;
}

function ensureAudio() {
  if (audioElement) return audioElement;
  const audio = new Audio();
  audio.preload = 'auto';
  audio.volume = 1;
  for (const event of ['play', 'pause', 'timeupdate', 'loadedmetadata', 'error', 'ended', 'waiting', 'canplay']) {
    audio.addEventListener(event, emit);
  }
  audio.addEventListener('ended', () => {
    window.dispatchEvent(new CustomEvent('hso:apple-private-ended'));
  });
  audioElement = audio;
  return audio;
}

function bytesToBase64(value) {
  const bytes = value instanceof Uint8Array ? value : new Uint8Array(value);
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

function base64ToBytes(value) {
  const binary = atob(String(value || ''));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function configureMediaKeys() {
  if (mediaKeysPromise) return mediaKeysPromise;
  mediaKeysPromise = (async () => {
    if (!navigator.requestMediaKeySystemAccess) throw new Error('APPLE_WIDEVINE_EME_UNAVAILABLE');
    const access = await navigator.requestMediaKeySystemAccess('com.widevine.alpha', [{
      initDataTypes: ['cenc'],
      audioCapabilities: [
        { contentType: 'audio/mp4; codecs="mp4a.40.2"' },
        { contentType: 'audio/mp4; codecs="mp4a.40.5"' },
        { contentType: 'audio/mp4; codecs="mp4a.40.29"' },
      ],
    }]);
    const keys = await access.createMediaKeys();
    try {
      const certificate = await api('widevine-cert');
      if (certificate.certificateBase64 && typeof keys.setServerCertificate === 'function') {
        await keys.setServerCertificate(base64ToBytes(certificate.certificateBase64));
      }
    } catch (error) {
      // A provider may omit the optional service certificate; the CDM still
      // performs the license exchange without exposing content keys to JS.
      console.warn('[music] Apple playback certificate unavailable:', String(error?.message || error));
    }
    const audio = ensureAudio();
    await audio.setMediaKeys(keys);
    if (!encryptedHandlerInstalled) {
      encryptedHandlerInstalled = true;
      audio.addEventListener('encrypted', async event => {
        try {
          const initData = event.initData ? new Uint8Array(event.initData) : new Uint8Array();
          if (!initData.length || !/^\d+$/.test(activeTrackId)) throw new Error('APPLE_WIDEVINE_INIT_DATA_INVALID');
          const sessionKey = activeTrackId + ':' + String(event.initDataType || 'cenc') + ':' + bytesToBase64(initData);
          if (sessions.has(sessionKey)) return;
          const mediaSession = keys.createSession();
          sessions.set(sessionKey, mediaSession);
          mediaSession.addEventListener('message', async messageEvent => {
            try {
              const result = await api('', {
                action: 'license',
                trackId: activeTrackId,
                trackUri: 'data:;base64,' + bytesToBase64(initData),
                challenge: bytesToBase64(new Uint8Array(messageEvent.message)),
                keySystem: 'com.widevine.alpha',
                isLibrary: false,
              });
              if (!result.license) throw new Error('APPLE_WIDEVINE_LICENSE_EMPTY');
              await mediaSession.update(base64ToBytes(result.license));
            } catch (error) {
              console.error('[music] Apple protected playback license failed:', String(error?.message || error));
              window.dispatchEvent(new CustomEvent('hso:apple-private-error', { detail: { message: String(error?.message || error) } }));
            }
          });
          await mediaSession.generateRequest(event.initDataType || 'cenc', event.initData);
        } catch (error) {
          console.error('[music] Apple encrypted media setup failed:', String(error?.message || error));
          window.dispatchEvent(new CustomEvent('hso:apple-private-error', { detail: { message: String(error?.message || error) } }));
        }
      });
    }
    return keys;
  })().catch(error => {
    mediaKeysPromise = null;
    throw error;
  });
  return mediaKeysPromise;
}

export async function playApplePrivateTrack(track, { startTime = 0, volume = 1 } = {}) {
  const id = String(track?.appleCatalogId || track?.id || '').trim();
  if (!/^\d{1,20}$/.test(id)) throw new Error('APPLE_CATALOG_SONG_ID_REQUIRED');
  const audio = ensureAudio();
  audio.pause();
  activeTrackId = id;
  const resolved = await api('', { action: 'resolve', trackId: id, language: navigator.language || 'en-US' });
  const asset = resolved.playback?.asset;
  if (!asset?.url || !/^https:\/\//i.test(asset.url)) {
    throw new Error('APPLE_PRIVATE_WEBPLAYBACK_PROGRESSIVE_ASSET_UNAVAILABLE');
  }
  await configureMediaKeys();
  audio.pause();
  audio.removeAttribute('src');
  audio.src = asset.url;
  audio.volume = Math.max(0, Math.min(1, Number(volume) || 1));
  audio.load();
  await new Promise((resolve, reject) => {
    if (audio.readyState >= 1 && Number.isFinite(Number(audio.duration))) return resolve();
    let settled = false;
    const finish = error => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      audio.removeEventListener('loadedmetadata', onReady);
      audio.removeEventListener('error', onError);
      error ? reject(error) : resolve();
    };
    const onReady = () => finish();
    const onError = () => finish(new Error('APPLE_PRIVATE_WEBPLAYBACK_MEDIA_LOAD_FAILED'));
    const timer = setTimeout(() => finish(new Error('APPLE_PRIVATE_WEBPLAYBACK_METADATA_TIMEOUT')), 15000);
    audio.addEventListener('loadedmetadata', onReady, { once: true });
    audio.addEventListener('error', onError, { once: true });
  });
  const offset = Math.max(0, Number(startTime) || 0);
  if (offset > 0 && Number.isFinite(Number(audio.duration))) {
    try { audio.currentTime = Math.min(offset, Math.max(0, Number(audio.duration) - 0.25)); } catch {}
  }
  await audio.play();
  return emit();
}

export function pauseApplePrivateTrack() {
  if (!audioElement) return false;
  audioElement.pause();
  return emit();
}

export async function resumeApplePrivateTrack() {
  if (!audioElement) throw new Error('APPLE_PRIVATE_PLAYER_NOT_READY');
  await audioElement.play();
  return emit();
}

export function seekApplePrivateTrack(seconds) {
  if (!audioElement || !Number.isFinite(Number(seconds))) return false;
  const duration = Number(audioElement.duration) || 0;
  audioElement.currentTime = Math.max(0, Math.min(Number(seconds), duration > 0 ? duration : Number(seconds)));
  return emit();
}

export function setApplePrivateVolume(value) {
  if (!audioElement) return false;
  audioElement.volume = Math.max(0, Math.min(1, Number(value) || 0));
  return emit();
}

export function stopApplePrivateTrack() {
  if (!audioElement) return false;
  audioElement.pause();
  audioElement.removeAttribute('src');
  audioElement.load();
  activeTrackId = '';
  for (const session of sessions.values()) {
    try { void session.close(); } catch {}
  }
  sessions.clear();
  return emit();
}

window.HSoApplePrivatePlayer = Object.freeze({
  play: playApplePrivateTrack,
  pause: pauseApplePrivateTrack,
  resume: resumeApplePrivateTrack,
  seek: seekApplePrivateTrack,
  setVolume: setApplePrivateVolume,
  stop: stopApplePrivateTrack,
  state: emit,
});
