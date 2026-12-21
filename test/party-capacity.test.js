import test from 'node:test';
import assert from 'node:assert/strict';
import { BitChordPartyClient, partyCapacityForVoiceChannel } from '../src/services/party-client.js';

test('always creates a 10-member party regardless of voice-channel population', () => {
  assert.equal(partyCapacityForVoiceChannel({ members: { size: 2 } }), 10);
  assert.equal(partyCapacityForVoiceChannel({ members: { size: 5 } }), 10);
  assert.equal(partyCapacityForVoiceChannel({ members: { size: 28 } }), 10);
});

test('rejects a party capacity above the configured 10-member limit', async () => {
  const partyClient = new BitChordPartyClient({
    server: 'https://party.example',
    appId: 'test-app',
    store: { state: { deviceId: 'device-id', party: null } },
  });
  await assert.rejects(partyClient.create({ maxMembers: 11 }), /capacity must use the configured setting/);
});

test('keeps the fixed 10-member capacity even with only the bot in voice', () => {
  assert.equal(partyCapacityForVoiceChannel({ members: { size: 1 } }), 10);
});

test('rejects a missing configured voice channel', () => {
  assert.throws(() => partyCapacityForVoiceChannel(null), /could not read.*voice channel/i);
});

test('includes maxMembers in the party creation payload', async (t) => {
  const state = { deviceId: 'discord-device', party: null };
  const store = {
    state,
    async update(mutator) { await mutator(this.state); },
  };
  const discordAvatarUrl = 'https://cdn.discordapp.com/avatars/123456/abcdef.png?size=256';
  const client = {
    user: {
      id: 'bot-user-id',
      username: 'bot_account_username',
      globalName: 'Global Bot Display Name',
      displayAvatarURL(options) {
        assert.deepEqual(options, { extension: 'png', size: 256 });
        return discordAvatarUrl;
      },
    },
    guilds: {
      cache: {
        get(id) {
          assert.equal(id, 'target-guild-id');
          return { members: { me: { displayName: 'HSoCrack Server Display Name' } } };
        },
      },
    },
  };
  const partyClient = new BitChordPartyClient({
    server: 'https://party.example',
    appId: 'test-app',
    store,
    client,
    guildId: 'target-guild-id',
  });
  partyClient.connect = () => {};

  let requestBody;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    requestBody = JSON.parse(options.body);
    return {
      ok: true,
      status: 201,
      async json() {
        return {
          code: 'AB12CD',
          token: 'party-token',
          you: { memberId: 'host-member' },
          party: { maxMembers: 10, members: [] },
        };
      },
    };
  });

  const created = await partyClient.create({ maxMembers: 10 });
  assert.equal(requestBody.maxMembers, 10);
  assert.equal(requestBody.displayName, 'HSoCrack Server Display Name');
  assert.equal(requestBody.avatarUrl, discordAvatarUrl);
  assert.equal(requestBody.userId, 'discord-app:test-app');
  assert.equal(requestBody.deviceId, 'discord-device');
  assert.equal(created.maxMembers, 10);
  assert.equal(created.inviteUrl, 'https://party.example/invite/AB12CD');
  assert.equal(store.state.party.maxMembers, 10);
});


test('refreshes the saved BitChord member identity from the current Discord bot profile', async (t) => {
  const discordAvatarUrl = 'https://cdn.discordapp.com/avatars/123456/updated-avatar.png?size=256';
  const state = {
    deviceId: 'discord-device',
    party: {
      code: 'AB12CD',
      token: 'saved-party-token',
      ownMemberId: 'host-member',
      members: [],
    },
  };
  const store = {
    state,
    async update(mutator) { await mutator(this.state); },
  };
  const client = {
    user: {
      id: 'bot-user-id',
      username: 'bot_account_username',
      globalName: 'Global Bot Display Name',
      displayAvatarURL() { return discordAvatarUrl; },
    },
    guilds: {
      cache: {
        get(id) {
          assert.equal(id, 'target-guild-id');
          return { members: { me: { displayName: 'Updated Server Display Name' } } };
        },
      },
    },
  };
  const partyClient = new BitChordPartyClient({
    server: 'https://party.example',
    appId: 'test-app',
    store,
    client,
    guildId: 'target-guild-id',
  });

  let requestUrl;
  let requestOptions;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requestUrl = url;
    requestOptions = options;
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          code: 'AB12CD',
          token: 'saved-party-token',
          you: { memberId: 'host-member' },
          party: {
            members: [{ memberId: 'host-member', displayName: 'Updated Server Display Name', avatarUrl: discordAvatarUrl }],
          },
        };
      },
    };
  });

  assert.equal(await partyClient.refreshIdentity(), true);
  assert.equal(requestUrl, 'https://party.example/api/parties/AB12CD/join');
  assert.equal(requestOptions.method, 'POST');
  assert.equal(requestOptions.headers.authorization, 'Bearer saved-party-token');
  const payload = JSON.parse(requestOptions.body);
  assert.equal(payload.displayName, 'Updated Server Display Name');
  assert.equal(payload.avatarUrl, discordAvatarUrl);
  assert.deepEqual(store.state.party.members, [
    { memberId: 'host-member', displayName: 'Updated Server Display Name', avatarUrl: discordAvatarUrl },
  ]);
});


test('raises an existing BitChord party to 10 and waits for server confirmation', async () => {
  const store = {
    state: {
      party: {
        code: 'AB12CD',
        token: 'party-token',
        maxMembers: 5,
        members: [],
      },
    },
    async update(mutator) { await mutator(this.state); },
  };
  const partyClient = new BitChordPartyClient({
    server: 'https://party.example',
    appId: 'test-app',
    store,
  });
  partyClient.waitForSocket = async () => true;
  partyClient.control = (action, fields) => {
    assert.equal(action, 'setMaxMembers');
    assert.deepEqual(fields, { maxMembers: 10 });
    queueMicrotask(() => partyClient.handleFrame({
      type: 'members',
      members: [],
      maxMembers: 10,
    }, 'AB12CD'));
    return true;
  };

  assert.equal(await partyClient.ensureMaxMembers(), true);
  assert.equal(store.state.party.maxMembers, 10);
});

test('deletes the linked Discord announcement when the BitChord party ends', async (t) => {
  const deleted = [];
  const fetched = [];
  const state = {
    deviceId: 'discord-device',
    party: {
      code: 'AB12CD',
      token: 'party-token',
      announcementChannelId: '1583972980982030448',
      announcementMessageId: 'announcement-message',
    },
  };
  const store = {
    state,
    async update(mutator) { await mutator(this.state); },
  };
  const client = {
    channels: {
      async fetch(channelId) {
        fetched.push(channelId);
        return {
          messages: {
            async fetch(messageId) {
              fetched.push(messageId);
              return {
                async delete() { deleted.push(messageId); },
              };
            },
          },
        };
      },
    },
  };
  const partyClient = new BitChordPartyClient({
    server: 'https://party.example',
    appId: 'test-app',
    store,
    client,
  });
  partyClient.waitForSocket = async () => false;

  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://party.example/api/parties/AB12CD/leave');
    assert.equal(options.method, 'POST');
    return { ok: true };
  });

  assert.equal(await partyClient.end(), true);
  assert.deepEqual(fetched, ['1583972980982030448', 'announcement-message']);
  assert.deepEqual(deleted, ['announcement-message']);
  assert.equal(store.state.party, null);
});

test('removes the announcement when the BitChord server reports that the party ended', async () => {
  const deleted = [];
  const state = {
    party: {
      code: 'AB12CD',
      token: 'party-token',
      announcementChannelId: '1583972980982030448',
      announcementMessageId: 'announcement-message',
    },
  };
  const store = {
    state,
    async update(mutator) { await mutator(this.state); },
  };
  const client = {
    channels: {
      async fetch(channelId) {
        assert.equal(channelId, '1583972980982030448');
        return {
          messages: {
            async fetch(messageId) {
              assert.equal(messageId, 'announcement-message');
              return { async delete() { deleted.push(messageId); } };
            },
          },
        };
      },
    },
  };
  const partyClient = new BitChordPartyClient({
    server: 'https://party.example',
    appId: 'test-app',
    store,
    client,
  });

  assert.equal(await partyClient.handleServerEndedParty('AB12CD'), true);
  assert.deepEqual(deleted, ['announcement-message']);
  assert.equal(store.state.party, null);
});

