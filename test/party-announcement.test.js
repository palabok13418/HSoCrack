import test from 'node:test';
import assert from 'node:assert/strict';
import { CommandHandler } from '../src/discord/command-handler.js';

function makeHandler({ announcementChannel, announcementChannelId = '1583972980982030448' } = {}) {
  const guildId = '111111111111111111';
  const voiceChannelId = '222222222222222222';
  const voiceChannel = {
    guild: { id: guildId },
    members: { size: 5 },
    isVoiceBased: () => true,
  };
  const store = {
    state: { party: null },
    async update(mutator) { mutator(this.state); },
  };
  const partyState = {
    code: 'AB12CD',
    maxMembers: 8,
    inviteUrl: 'https://api.bitchord.kushagrasingh.in/invite/AB12CD',
    announcementMessageId: null,
  };
  const party = {
    current: null,
    async create(options) {
      assert.equal(options.maxMembers, 8);
      const existed = Boolean(this.current);
      this.current = this.current || { ...partyState };
      store.state.party = this.current;
      return { ...partyState, alreadyExisted: existed };
    },
  };
  const sent = [];
  const fetches = [];
  const destination = announcementChannel || {
    guild: { id: guildId },
    isTextBased: () => true,
    async send(payload) {
      sent.push(payload);
      return { id: '333333333333333333' };
    },
  };
  const client = {
    channels: {
      async fetch(id) {
        fetches.push(id);
        if (id === voiceChannelId) return voiceChannel;
        if (announcementChannelId && id === announcementChannelId) return destination;
        throw new Error('Unexpected channel lookup: ' + id);
      },
    },
  };
  const handler = Object.create(CommandHandler.prototype);
  Object.assign(handler, {
    client,
    config: {
      guildId: () => guildId,
      voiceChannelId: () => voiceChannelId,
      partyAnnouncementChannelId: announcementChannelId,
    },
    store,
    party,
    idleCleanup: { async refresh() {} },
  });
  handler.requireControl = async () => {};
  return { handler, store, party, sent, fetches, announcementChannelId };
}

test('posts a scannable BitChord QR and both requested links without displaying the party code', async () => {
  const { handler, store, sent, fetches, announcementChannelId } = makeHandler();
  const response = await handler.execute('party-create', { source: 'slash' });

  assert.deepEqual(fetches, ['222222222222222222', announcementChannelId]);
  assert.equal(sent.length, 1);
  const payload = sent[0];
  const embed = payload.embeds[0].toJSON();
  assert.ok(!embed.title);
  assert.ok(!embed.url);
  assert.equal(payload.components, undefined);
  assert.ok(!embed.description.includes('**Party code**'));
  assert.ok(!embed.description.includes(String.fromCharCode(96) + 'AB12CD' + String.fromCharCode(96)));
  assert.ok(embed.description.includes('[Download BitChord App](https://github.com/kushagrasinghx/BitChord/releases)'));
  assert.ok(embed.description.includes('[Visit BitChord](https://bitchord-8bw.pages.dev/invite/AB12CD)'));
  assert.ok(!embed.description.includes('Open Party Invite'));
  assert.equal(embed.image.url, 'attachment://hso-crack-bitchord-party-qr.png');
  assert.equal(payload.files.length, 1);
  assert.ok(!payload.files[0].description);
  const png = payload.files[0].attachment;
  assert.ok(Buffer.isBuffer(png));
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(store.state.party.announcementMessageId, '333333333333333333');
  assert.equal(store.state.party.announcementChannelId, announcementChannelId);
  assert.equal(response, 'BitChord party created.');
});

test('returns the party code and invite privately when no announcement channel is configured', async () => {
  const { handler, fetches, sent } = makeHandler({ announcementChannelId: null });
  const response = await handler.execute('party-create', { source: 'slash' });

  assert.deepEqual(fetches, ['222222222222222222']);
  assert.equal(sent.length, 0);
  assert.match(response, /Party code: AB12CD/);
  assert.match(response, /https:\/\/bitchord-8bw\.pages\.dev\/invite\/AB12CD/);
});

test('does not repost an announcement when /start party is run for an already-announced room', async () => {
  const { handler, party, sent, fetches } = makeHandler();
  party.current = { code: 'AB12CD', announcementMessageId: 'existing-announcement' };
  const response = await handler.execute('party-create', { source: 'slash' });

  assert.equal(sent.length, 0);
  assert.deepEqual(fetches, ['222222222222222222']);
  assert.equal(response, 'BitChord party created.');
});

test('does not send the QR announcement to a channel outside the configured guild', async () => {
  const channel = {
    guild: { id: '999999999999999999' },
    isTextBased: () => true,
    async send() { assert.fail('must not send outside configured server'); },
  };
  const { handler } = makeHandler({ announcementChannel: channel });
  await assert.rejects(
    handler.publishPartyAnnouncement({
      code: 'AB12CD',
      maxMembers: 8,
      inviteUrl: 'https://api.bitchord.kushagrasingh.in/invite/AB12CD',
    }),
    /outside the configured Discord server/,
  );
});


test('deletes the ephemeral /start party success reply after posting the QR announcement', async () => {
  const { handler } = makeHandler();
  let deleted = false;
  const interaction = {
    guildId: '111111111111111111',
    commandName: 'start',
    member: {},
    user: { id: '444444444444444444' },
    isStringSelectMenu: () => false,
    isChatInputCommand: () => true,
    async deferReply(options) { assert.deepEqual(options, { ephemeral: true }); },
    async deleteReply() { deleted = true; },
    async editReply() { assert.fail('successful /start should not leave a status reply'); },
  };
  handler.execute = async (action) => {
    assert.equal(action, 'party-create');
    return 'BitChord party created.';
  };

  await handler.handleInteraction(interaction);
  assert.equal(deleted, true);
});
