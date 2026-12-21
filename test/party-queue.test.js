import test from 'node:test';
import assert from 'node:assert/strict';
import { BitChordPartyClient } from '../src/services/party-client.js';
import { CommandHandler } from '../src/discord/command-handler.js';
import { partyQueueUpcomingTracks } from '../src/utils.js';

function makeStore() {
  return {
    state: {
      party: {
        code: 'ABC123',
        ownMemberId: 'bot-member',
        members: [],
        queue: null,
        playback: null,
      },
      current: { id: 'local-current', title: 'Current Song', artist: 'Artist', duration: 180 },
      queue: [{ id: 'local-next', title: 'Local Next', artist: 'Artist', duration: 200 }],
    },
    async update(mutator) {
      mutator(this.state);
      return this.state;
    },
  };
}

test('receives the hosted party queue from welcome and live queue frames', () => {
  const store = makeStore();
  const client = new BitChordPartyClient({ server: 'https://party.example', appId: 'app-id', store });

  client.handleFrame({
    type: 'welcome',
    party: {
      members: [],
      playback: {
        seq: 1,
        queueIndex: -1,
        track: { videoId: 'current-id', title: 'Current Song', artist: 'Artist', durationMs: 180000 },
      },
      queue: {
        seq: 4,
        index: -1,
        items: [{ videoId: 'next-id', title: 'Party Next', artist: 'Party Artist', durationMs: 210000 }],
      },
    },
  }, 'ABC123');

  assert.equal(store.state.party.queue.seq, 4);
  assert.equal(store.state.party.queue.items[0].title, 'Party Next');
  assert.equal(store.state.party.playback.track.title, 'Current Song');

  client.handleFrame({
    type: 'queue',
    queue: {
      seq: 5,
      index: -1,
      items: [
        { videoId: 'next-id', title: 'Party Next', artist: 'Party Artist', durationMs: 210000 },
        { videoId: 'later-id', title: 'Party Later', artist: 'Party Artist', durationMs: 190000 },
      ],
    },
  }, 'ABC123');

  assert.equal(store.state.party.queue.seq, 5);
  assert.deepEqual(store.state.party.queue.items.map((track) => track.title), ['Party Next', 'Party Later']);
});

test('ignores stale party queue frames and follows the active index from playback state frames', () => {
  const store = makeStore();
  store.state.party.queue = {
    seq: 8,
    index: -1,
    items: [
      { videoId: 'current-id', title: 'Current Song', artist: 'Artist', durationMs: 180000 },
      { videoId: 'next-id', title: 'Party Next', artist: 'Artist', durationMs: 210000 },
    ],
  };
  const client = new BitChordPartyClient({ server: 'https://party.example', appId: 'app-id', store });

  client.handleFrame({
    type: 'queue',
    queue: { seq: 7, index: -1, items: [{ videoId: 'stale', title: 'Stale queue item' }] },
  }, 'ABC123');
  assert.equal(store.state.party.queue.seq, 8);
  assert.equal(store.state.party.queue.items[0].videoId, 'current-id');

  client.handleFrame({
    type: 'state',
    playback: {
      seq: 2,
      queueIndex: 0,
      isPlaying: true,
      track: { videoId: 'current-id', title: 'Current Song', artist: 'Artist' },
    },
  }, 'ABC123');
  assert.equal(store.state.party.queue.index, 0);
});

test('party queue display skips the active and previously played tracks', () => {
  const upcoming = partyQueueUpcomingTracks({
    index: 1,
    items: [
      { videoId: 'past', title: 'Already Played', artist: 'Artist', durationMs: 180000 },
      { videoId: 'current', title: 'Now Playing', artist: 'Artist', durationMs: 190000 },
      { videoId: 'next', title: 'Next Song', artist: 'Artist', durationMs: 210000 },
      { videoId: 'later', title: 'Later Song', artist: 'Artist', durationMs: 200000 },
    ],
  });

  assert.deepEqual(upcoming.map((track) => track.title), ['Next Song', 'Later Song']);
  assert.equal(upcoming[0].duration, 210);
});

test('/queue prefers the live bot-hosted party queue over the local queue', async () => {
  const handler = Object.create(CommandHandler.prototype);
  handler.store = makeStore();
  handler.party = {
    current: {
      code: 'ABC123',
      playback: { track: { videoId: 'party-current', title: 'Party Current', artist: 'Artist', durationMs: 185000 } },
      queue: {
        seq: 2,
        index: -1,
        items: [{ videoId: 'party-next', title: 'Party Next', artist: 'Party Artist', durationMs: 210000 }],
      },
    },
  };

  const message = await handler.execute('queue', { source: 'slash' });
  assert.match(message, /Bot-hosted BitChord party queue/);
  assert.match(message, /Party Current — Artist/);
  assert.match(message, /Party Next — Party Artist/);
  assert.doesNotMatch(message, /Local Next/);
});

test('initial party queue sync treats all local queue entries as upcoming', () => {
  const client = Object.create(BitChordPartyClient.prototype);
  client.store = {
    state: {
      queue: [
        { id: 'one', title: 'One', artist: 'Artist', duration: 180 },
        { id: 'two', title: 'Two', artist: 'Artist', duration: 200 },
      ],
    },
  };
  let sent = null;
  client.control = (action, fields) => {
    sent = { action, fields };
    return true;
  };

  assert.equal(client.syncQueue(), true);
  assert.equal(sent.action, 'setQueue');
  assert.equal(sent.fields.queueIndex, -1);
  assert.deepEqual(sent.fields.queue.map((track) => track.title), ['One', 'Two']);
});

test('does not send an empty setQueue frame when a new party has no upcoming tracks', () => {
  const client = Object.create(BitChordPartyClient.prototype);
  client.store = { state: { queue: [] } };
  client.store.state.party = null;
  let sent = null;
  client.control = (action, fields) => {
    sent = { action, fields };
    return true;
  };

  assert.equal(client.syncQueue(), true);
  assert.equal(sent, null, 'a new party should keep the backend initial [] queue intact');
});

test('uses queueClear instead of setQueue([]) when clearing existing party tracks', () => {
  const client = Object.create(BitChordPartyClient.prototype);
  client.store = { state: { queue: [] } };
  client.store.state.party = {
    queue: {
      seq: 5,
      index: -1,
      items: [{ videoId: 'queued', title: 'Queued song', artist: 'Artist', durationMs: 120000 }],
    },
  };
  let sent = null;
  client.control = (action, fields = {}) => {
    sent = { action, fields };
    return true;
  };

  assert.equal(client.syncQueue(), true);
  assert.deepEqual(sent, { action: 'queueClear', fields: {} });
});

test('normalises a legacy null queue items field to an empty local queue', () => {
  const store = makeStore();
  const client = new BitChordPartyClient({ server: 'https://party.example', appId: 'app-id', store });

  client.handleFrame({
    type: 'welcome',
    party: {
      members: [],
      playback: null,
      queue: { seq: 2, index: -1, items: null },
    },
  }, 'ABC123');

  assert.deepEqual(store.state.party.queue.items, []);
  assert.equal(store.state.party.queue.index, -1);
});

test('notifies the AutoMix preloader after party queue and playback-cursor updates', async () => {
  const store = makeStore();
  const client = new BitChordPartyClient({
    server: 'https://party.example',
    appId: 'app-id',
    store,
  });
  const received = [];
  client.onQueue = (queue) => {
    received.push({
      seq: queue?.seq,
      index: queue?.index,
      next: partyQueueUpcomingTracks(queue)?.[0]?.id || null,
    });
  };

  client.handleFrame({
    type: 'welcome',
    party: {
      members: [],
      playback: {
        seq: 1,
        queueIndex: -1,
        track: { videoId: 'current-id', title: 'Current', artist: 'Artist' },
      },
      queue: {
        seq: 2,
        index: -1,
        items: [
          { videoId: 'next-id', title: 'Next', artist: 'Artist', durationMs: 190000 },
        ],
      },
    },
  }, 'ABC123');
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(received.at(-1), { seq: 2, index: -1, next: 'next-id' });

  client.handleFrame({
    type: 'state',
    playback: {
      seq: 2,
      queueIndex: 0,
      isPlaying: true,
      track: { videoId: 'next-id', title: 'Next', artist: 'Artist' },
    },
  }, 'ABC123');
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(received.at(-1), { seq: 2, index: 0, next: null });
});
