import { DiscordSDK } from '@discord/embedded-app-sdk';
import { config } from '@/config';
import { isDiscordActivityHost } from './isDiscordActivityHost';

let sdk: DiscordSDK | null = null;
let handshake: Promise<boolean> | null = null;

/**
 * Discord loads Activities through a *.discordsays.com proxy origin. Only
 * create the SDK in that iframe; an ordinary browser preview remains usable
 * without waiting for Discord's RPC transport.
 */
export function startDiscordActivityHandshake(): Promise<boolean> {
  if (typeof window === 'undefined' || !isDiscordActivityHost(window.location.hostname)) {
    return Promise.resolve(false);
  }

  if (handshake) return handshake;

  sdk = new DiscordSDK(config.discordClientId);
  handshake = sdk.ready().then(() => {
    document.documentElement.dataset.discordActivity = 'ready';
    window.dispatchEvent(new CustomEvent('bitchord:discord-ready'));
    return true;
  }).catch((error: unknown) => {
    document.documentElement.dataset.discordActivity = 'error';
    console.error('[discord activity] Embedded App SDK handshake failed:', error);
    return false;
  });

  return handshake;
}

export function getDiscordActivitySdk(): DiscordSDK | null {
  return sdk;
}
