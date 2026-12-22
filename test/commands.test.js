import test from 'node:test';
import assert from 'node:assert/strict';
import { commandData } from '../src/discord/commands.js';

test('publishes the expected slash command roots', () => {
  assert.deepEqual(commandData.map((command) => command.name), [
    'play', 'pause', 'resume', 'loop', 'shuffle', 'seek', 'previous', 'fwd', 'stop',
    'queue', 'lyrics', 'mute', 'end', 'start', 'status', 'save',
  ]);
});

test('restores lyrics as a simple current-track command', () => {
  const lyrics = commandData.find((command) => command.name === 'lyrics');
  assert.ok(lyrics);
  assert.equal(lyrics.options?.length || 0, 0);
});

test('play accepts a search phrase for its interactive result menu', () => {
  const play = commandData.find((command) => command.name === 'play');
  assert.deepEqual(play.options.map((option) => option.name), ['song', 'playlist']);
  assert.equal(play.options[0].options[0].name, 'song');
  assert.equal(play.options[0].options[0].required, true);
  assert.equal(play.options[1].options[0].name, 'url');
  assert.equal(play.options[1].options[0].required, true);
});

test('party commands use the grouped paths without an ownership-transfer command', () => {
  const end = commandData.find((command) => command.name === 'end');
  const start = commandData.find((command) => command.name === 'start');
  assert.deepEqual(end.options.map((option) => option.name), ['everything', 'party']);
  assert.deepEqual(start.options.map((option) => option.name), ['party']);
  assert.ok(!commandData.some((command) => command.name === 'transfer'));
});

test('does not reintroduce the removed Activity or legacy command roots', () => {
  const roots = commandData.map((command) => command.name);
  for (const removed of ['activity', 'music', 'party', 'settings', 'setup', 'voicecommands', 'help', 'skip', 'replay']) {
    assert.ok(!roots.includes(removed), 'unexpected command root: ' + removed);
  }
});
