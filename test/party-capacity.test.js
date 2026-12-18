import test from 'node:test';
import assert from 'node:assert/strict';
import { BitChordPartyClient, partyCapacityForGuild } from '../src/services/party-client.js';

test('uses the current Discord server member count as the party capacity', () => {
  assert.equal(partyCapacityForGuild({ memberCount: 8 }), 8);
});

test('caps party capacity at BitChord maximum of 10', () => {
  assert.equal(partyCapacityForGuild({ memberCount: 28 }), 10);
});

test('respects BitChord minimum capacity of 2', () => {
  assert.equal(partyCapacityForGuild({ memberCount: 1 }), 2);
});

test('rejects an unavailable Discord member count', () => {
  assert.throws(() => partyCapacityForGuild(null), /could not read.*member count/i);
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
  assert.equal(store.state.party.maxMembers, 8);
});
