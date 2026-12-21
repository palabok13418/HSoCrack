import test from 'node:test';
import assert from 'node:assert/strict';
import { getConfiguredGuilds } from '../src/config.js';

const main = {
  DISCORD_GUILD_ID: '111111111111111111',
  DISCORD_VOICE_CHANNEL_ID: '211111111111111111',
};

test('loads the main server and the numbered additional server slots', () => {
  const servers = getConfiguredGuilds({
    ...main,
    DISCORD_GUILD_ID_1: '122222222222222222',
    DISCORD_VOICE_CHANNEL_ID_1: '222222222222222222',
    BITCHORD_PARTY_ANNOUNCEMENT_CHANNEL_ID_1: '322222222222222222',
    DISCORD_GUILD_ID_3: '133333333333333333',
    DISCORD_VOICE_CHANNEL_ID_3: '233333333333333333',
  });

  assert.deepEqual(servers.map((server) => ({
    index: server.index,
    guildId: server.guildId,
    voiceChannelId: server.voiceChannelId,
    partyAnnouncementChannelId: server.partyAnnouncementChannelId,
  })), [
    {
      index: 0,
      guildId: main.DISCORD_GUILD_ID,
      voiceChannelId: main.DISCORD_VOICE_CHANNEL_ID,
      partyAnnouncementChannelId: '1583972980982030448',
    },
    {
      index: 1,
      guildId: '122222222222222222',
      voiceChannelId: '222222222222222222',
      partyAnnouncementChannelId: '322222222222222222',
    },
    {
      index: 3,
      guildId: '133333333333333333',
      voiceChannelId: '233333333333333333',
      partyAnnouncementChannelId: '',
    },
  ]);
});

test('requires a fixed voice channel for every enabled additional server', () => {
  assert.throws(
    () => getConfiguredGuilds({ ...main, DISCORD_GUILD_ID_1: '122222222222222222' }),
    /Set DISCORD_VOICE_CHANNEL_ID_1/,
  );
});

test('rejects duplicate server or voice-channel assignments', () => {
  assert.throws(
    () => getConfiguredGuilds({
      ...main,
      DISCORD_GUILD_ID_1: main.DISCORD_GUILD_ID,
      DISCORD_VOICE_CHANNEL_ID_1: '222222222222222222',
    }),
    /duplicates a Discord server/,
  );
  assert.throws(
    () => getConfiguredGuilds({
      ...main,
      DISCORD_GUILD_ID_1: '122222222222222222',
      DISCORD_VOICE_CHANNEL_ID_1: main.DISCORD_VOICE_CHANNEL_ID,
    }),
    /duplicates a voice channel/,
  );
});

test('rejects stray per-server channel settings without a matching server ID', () => {
  assert.throws(
    () => getConfiguredGuilds({ ...main, DISCORD_VOICE_CHANNEL_ID_2: '222222222222222222' }),
    /DISCORD_GUILD_ID_2 is empty/,
  );
});

test('accepts the main server plus all 10 additional server slots', () => {
  const env = { ...main };
  for (let index = 1; index <= 10; index++) {
    env['DISCORD_GUILD_ID_' + index] = String(300000000000000000n + BigInt(index));
    env['DISCORD_VOICE_CHANNEL_ID_' + index] = String(400000000000000000n + BigInt(index));
  }
  assert.equal(getConfiguredGuilds(env).length, 11);
});
