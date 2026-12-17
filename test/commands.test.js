import test from 'node:test';
import assert from 'node:assert/strict';
import { commandData } from '../src/discord/commands.js';

test('publishes the categorized Discord command menu', () => {
  const names = commandData.map((command) => command.name);
  assert.deepEqual(names, ['music', 'queue', 'party', 'voicecommands', 'setup', 'settings', 'status', 'help']);
});

test('music commands are exposed as native subcommands', () => {
  const music = commandData.find((command) => command.name === 'music');
  const names = music.options.map((option) => option.name);
  for (const name of ['play', 'playnow', 'search', 'pause', 'resume', 'skip', 'previous', 'stop', 'seek', 'replay', 'shuffle', 'loop', 'nowplaying']) {
    assert.ok(names.includes(name), `missing /music ${name}`);
  }
  assert.ok(music.options.find((option) => option.name === 'play').options.find((option) => option.name === 'song').autocomplete);
});

test('queue and party commands are grouped under their own roots', () => {
  const queue = commandData.find((command) => command.name === 'queue');
  const party = commandData.find((command) => command.name === 'party');
  assert.deepEqual(queue.options.map((option) => option.name), ['show', 'next', 'remove', 'clear', 'move']);
  assert.deepEqual(party.options.map((option) => option.name), ['create', 'end', 'status']);
  assert.ok(!commandData.some((command) => command.name === 'volume'));
});
