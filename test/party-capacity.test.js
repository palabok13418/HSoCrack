import test from 'node:test';
import assert from 'node:assert/strict';
import { BitChordPartyClient, partyCapacityForVoiceChannel } from '../src/services/party-client.js';

test('uses the current voice-channel participant count as the party capacity', () => {
  assert.equal(partyCapacityForVoiceChannel({ members: { size: 8 } }), 8);
});

test('caps party capacity at 8 even when more people are in the call', () => {
  assert.equal(partyCapacityForVoiceChannel({ members: { size: 28 } }), 8);
});

test('rejects a party capacity above the configured 8-member limit', async () => {
  const partyClient = new BitChordPartyClient({
    server: 'https://party.example',
    appId: 'test-app',
    store: { state: { deviceId: 'device-id', party: null } },
  });
  await assert.rejects(partyClient.create({ maxMembers: 9 }), /between 2 and 8/);
});

test('respects BitChord minimum capacity of 2', () => {
  assert.equal(partyCapacityForVoiceChannel({ members: { size: 1 } }), 2);
});

test('rejects an unavailable voice-channel participant count', () => {
  assert.throws(() => partyCapacityForVoiceChannel(null), /could not read.*participant count/i);
});

test('includes maxMembers in the party creation payload', async (t) => {
  const state = { deviceId: 'discord-device', party: null };
  const store = {
    state,
    async update(mutator) { await mutator(this.state); },
  };
  const partyClient = new BitChordPartyClient({
    server: 'https://party.example',
    appId: 'test-app',
    store,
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
          party: { maxMembers: 8, members: [] },
        };
      },
    };
  });

  const created = await partyClient.create({ maxMembers: 8 });
  assert.equal(requestBody.maxMembers, 8);
  assert.equal(created.maxMembers, 8);
  assert.equal(created.inviteUrl, 'https://party.example/invite/AB12CD');
  assert.equal(store.state.party.maxMembers, 8);
});
