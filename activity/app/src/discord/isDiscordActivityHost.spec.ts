import { describe, expect, it } from 'vitest';
import { isDiscordActivityHost } from './isDiscordActivityHost';

describe('isDiscordActivityHost', () => {
  it('recognizes Discord Activity proxy hosts', () => {
    expect(isDiscordActivityHost('1582977609359294616.discordsays.com')).toBe(true);
    expect(isDiscordActivityHost('123456.discordsays.com')).toBe(true);
  });

  it('does not start the Discord handshake on ordinary hosts', () => {
    expect(isDiscordActivityHost('7df9da61.bots.kravn.org')).toBe(false);
    expect(isDiscordActivityHost('bitchord-8bw.pages.dev')).toBe(false);
    expect(isDiscordActivityHost('discordsays.com.attacker.example')).toBe(false);
  });
});
