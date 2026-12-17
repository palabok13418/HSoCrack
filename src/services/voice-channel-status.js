const MAX_STATUS_LENGTH = 500;

function cleanStatusPart(value, fallback) {
  const cleaned = String(value ?? '')
    .replace(/[\\u0000-\\u001f\\u007f]/g, ' ')
    .replace(/\\s+/g, ' ')
    .trim();
  return cleaned || fallback;
}

export function buildVoiceChannelStatus(track) {
  if (!track) return null;

  const title = cleanStatusPart(track.title, 'Unknown Song');
  const artist = cleanStatusPart(track.artist, 'Unknown Artist');
  return Array.from(title + ' • ' + artist).slice(0, MAX_STATUS_LENGTH).join('');
}

function permissionErrorMessage(error) {
  const code = Number(error?.code ?? error?.rawError?.code ?? 0);
  if (code === 50013 || Number(error?.status) === 403) {
    return 'Discord denied the voice-channel status update. Grant the bot Set Voice Channel Status in its fixed voice channel. If the bot is not connected to that channel, it also needs Manage Channels.';
  }
  return 'Could not update the voice-channel status: ' + (error?.message || String(error));
}

export class VoiceChannelStatusService {
  constructor({ client, config, store }) {
    this.client = client;
    this.config = config;
    this.store = store;
    this.lastStatus = Symbol('not-synced');
    this.lastFailure = '';
    this.updateQueue = Promise.resolve();
  }

  sync() {
    // Serialize changes and read the latest track only when this update reaches
    // the front of the queue, so a delayed request cannot overwrite a newer song.
    this.updateQueue = this.updateQueue.catch(() => {}).then(async () => {
      const channelId = this.config.voiceChannelId();
      const status = buildVoiceChannelStatus(this.store.state.current || null);
      if (status === this.lastStatus) return;

      try {
        await this.client.rest.put(`/channels/${channelId}/voice-status`, {
          body: { status },
        });
        this.lastStatus = status;
        this.lastFailure = '';
        console.info(status
          ? '[channel-status] Updated: ' + status
          : '[channel-status] Cleared; nothing is playing.');
      } catch (error) {
        const message = permissionErrorMessage(error);
        if (message !== this.lastFailure) console.warn('[channel-status] ' + message);
        this.lastFailure = message;
      }
    });
    return this.updateQueue;
  }
}

