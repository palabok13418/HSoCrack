import test from 'node:test';
import assert from 'node:assert/strict';
import { BOT_MANUAL_TITLE, buildBotManualEmbeds } from '../src/discord/manual.js';

test('keeps only the useful shared-session and utility command guide', () => {
  const embeds = buildBotManualEmbeds().map((embed) => embed.toJSON());
  const content = embeds.map((embed) => embed.title + '\\n' + embed.description).join('\\n');

  assert.equal(embeds.length, 1);
  assert.equal(embeds[0].title, BOT_MANUAL_TITLE);
  for (const command of [
    '/start party', '/mute', '/end party', '/end everything',
    '/lyrics', '/status', '/save',
  ]) {
    assert.ok(content.includes(command), 'manual should include ' + command);
  }
  for (const playbackCommand of [
    '/play', '/pause', '/resume', '/previous', '/seek', '/stop',
    '/queue', '/shuffle', '/loop',
  ]) {
    assert.ok(!content.includes(playbackCommand), 'manual should omit self-explanatory playback command ' + playbackCommand);
  }
  assert.doesNotMatch(content, /HSoCrack — Quick guide|Hands-free controls|Hey Bit/);
  assert.doesNotMatch(content, /\\baddons?\\b|Ephemera|Audius|Jamendo|YouTube Music|LRCLIB/i);
});

test('manual content fits Discord embed description limits', () => {
  for (const embed of buildBotManualEmbeds()) {
    const json = embed.toJSON();
    assert.ok(json.title.length <= 256);
    assert.ok(json.description.length <= 4096);
  }
});
