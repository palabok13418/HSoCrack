export function isDiscordActivityHost(hostname: string): boolean {
  return hostname.toLowerCase().endsWith('.discordsays.com');
}
