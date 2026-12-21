import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioService } from '../src/services/audio-player.js';
import { CommandHandler } from '../src/discord/command-handler.js';

test('tracks multiple mute requesters and restores output when the last request clears', () => {
  const audio = Object.create(AudioService.prototype);
  audio.outputMuteUsers = new Set();
  let mixerMuted = false;
  audio.mixer = { setMuted(value) { mixerMuted = value; } };

  assert.deepEqual(audio.toggleOutputMuteForUser('user-a'), { mutedForUser: true, outputMuted: true });
  assert.equal(mixerMuted, true);
  assert.deepEqual(audio.toggleOutputMuteForUser('user-b'), { mutedForUser: true, outputMuted: true });
  assert.deepEqual(audio.toggleOutputMuteForUser('user-a'), { mutedForUser: false, outputMuted: true });
  assert.equal(audio.clearOutputMuteForUser('user-b'), true);
  assert.equal(audio.isOutputMuted(), false);
  assert.equal(mixerMuted, false);
});

function makeMuteHandler({ members = [{ memberId: 'bot-member' }, { memberId: 'listener-member' }], status = 'playing' } = {}) {
  const audio = Object.create(AudioService.prototype);
  audio.outputMuteUsers = new Set();
  audio.player = { state: { status } };
  audio.toggleOutputMuteForUser = (userId) => {
    const mutedForUser = !audio.outputMuteUsers.has(userId);
    if (mutedForUser) audio.outputMuteUsers.add(userId);
    else audio.outputMuteUsers.delete(userId);
    return { mutedForUser, outputMuted: audio.outputMuteUsers.size > 0 };
  };
  const handler = Object.create(CommandHandler.prototype);
  Object.assign(handler, {
    party: { current: { code: 'ROOM42', ownMemberId: 'bot-member', members } },
    config: { guildId: () => 'guild-id', voiceChannelId: () => 'voice-channel' },
    store: { state: { current: { id: 'song-id', title: 'A Song' } } },
    audio,
    client: { guilds: { cache: new Map() } },
  });
  return { handler };
}

test('/mute silences the channel while a shared BitChord party is active', async () => {
  const { handler } = makeMuteHandler();
  const response = await handler.execute('mute', {
    userId: 'listener-id',
    member: { voice: { channelId: 'voice-channel' } },
  });

  assert.match(response, /silent for everyone in the Discord voice channel/);
  assert.match(response, /BitChord party playback keeps running/);
  assert.equal(handler.audio.outputMuteUsers.has('listener-id'), true);
});

test('/mute requires another BitChord member besides HSoCrack', async () => {
  const { handler } = makeMuteHandler({ members: [{ memberId: 'bot-member' }] });
  await assert.rejects(
    handler.execute('mute', { userId: 'listener-id', member: { voice: { channelId: 'voice-channel' } } }),
    /after at least one other person joins/,
  );
});

test('/mute requires the caller to be in the configured Discord voice channel', async () => {
  const { handler } = makeMuteHandler();
  await assert.rejects(
    handler.execute('mute', { userId: 'listener-id', member: { voice: { channelId: 'elsewhere' } } }),
    /Join HSoCrack’s configured Discord voice channel/,
  );
});

test('/mute rejects when no music stream is active', async () => {
  const { handler } = makeMuteHandler({ status: 'idle' });
  await assert.rejects(
    handler.execute('mute', { userId: 'listener-id', member: { voice: { channelId: 'voice-channel' } } }),
    /There is no active music stream/,
  );
});
