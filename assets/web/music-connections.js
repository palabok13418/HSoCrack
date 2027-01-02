const panel = document.getElementById('account-panel-connections');
if (panel) {
  const providers = {
    youtube: { label: 'LastWave', status: 'Open LastWave to sign in with your Google account.' },
    spotify: { label: 'Mystify', status: 'Open Mystify to sign in with your Spotify account.' },
    apple: { label: 'Apple Music Rust', status: 'Open Apple Music Rust to sign in with your Apple Account.' },
  };
  for (const [key, provider] of Object.entries(providers)) {
    const status = panel.querySelector('[data-provider-status="' + key + '"]');
    if (status) status.textContent = provider.status;
    const card = panel.querySelector('[data-provider-card="' + key + '"]');
    if (card) card.dataset.wrapperMode = 'true';
    const connect = panel.querySelector('[data-provider-connect="' + key + '"]');
    if (connect) {
      connect.removeAttribute('href');
      connect.removeAttribute('aria-disabled');
      connect.disabled = true;
      connect.hidden = true;
    }
    const disconnect = panel.querySelector('[data-provider-disconnect="' + key + '"]');
    if (disconnect) disconnect.hidden = true;
  }
  try { localStorage.removeItem('hsocrack:apple-music-authorized:v1'); } catch {}
  window.HSoMusicConnections = Object.freeze({
    wrapperMode: true,
    refresh: async () => {},
    loadMusicKit: async () => null,
  });
}
