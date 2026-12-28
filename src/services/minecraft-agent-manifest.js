export function normalizeMinecraftGamertag(value) {
  const gamertag = String(value || '').normalize('NFC').trim();
  if (!gamertag || [...gamertag].length > 16 || /[\u0000-\u001f\u007f-\u009f]/u.test(gamertag)) return '';
  if (!/[\p{L}\p{N}]/u.test(gamertag)) return '';
  return gamertag;
}

export function floodgateUuidFromXuid(value) {
  const decimal = String(value ?? '').trim();
  if (!/^\d{1,20}$/.test(decimal)) return '';
  let xuid;
  try { xuid = BigInt(decimal); } catch { return ''; }
  if (xuid <= 0n || xuid > 0xffffffffffffffffn) return '';
  const hex = xuid.toString(16).padStart(16, '0');
  return '00000000-0000-0000-' + hex.slice(0, 4) + '-' + hex.slice(4);
}

async function resolveFloodgateUuid(gamertag, fetchImpl) {
  const response = await fetchImpl(
    'https://api.geysermc.org/v2/xbox/xuid/' + encodeURIComponent(gamertag),
    {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(12_000),
    },
  );
  if (response.status === 400 || response.status === 404) return '';
  if (!response.ok) {
    throw new Error('Geyser Global API returned HTTP ' + response.status + '.');
  }
  const body = await response.text();
  if (body.length > 16_384) throw new Error('Geyser Global API response was too large.');
  const match = body.match(/"xuid"\s*:\s*"?([0-9]{1,20})"?/);
  return floodgateUuidFromXuid(match?.[1] || '');
}

/**
 * Builds a complete, fail-closed snapshot for the Fabric connector.
 * A transient membership or Geyser API error rejects the entire snapshot;
 * callers must never publish a partial manifest as an authoritative list.
 */
export async function buildMinecraftAgentManifest({
  users,
  getGuildMember,
  refreshXboxConnection,
  fetchImpl = fetch,
  now = Date.now,
}) {
  if (!Array.isArray(users) || typeof getGuildMember !== 'function' ||
      typeof refreshXboxConnection !== 'function') {
    throw new Error('Minecraft agent manifest dependencies are incomplete.');
  }

  const candidates = users.filter((user) =>
    /^\d{15,25}$/.test(String(user?.discordId || '')) &&
    Boolean(user?.minecraftOAuthTokens?.accessToken)
  );
  if (candidates.length > 500) {
    throw new Error('Minecraft agent manifest exceeded its safe account limit.');
  }

  const players = new Map();
  for (const user of candidates) {
    const discordId = String(user.discordId);
    const membership = await getGuildMember(discordId);
    if (!membership?.ok) {
      throw new Error('Discord guild membership verification is temporarily unavailable.');
    }
    const member = membership.member;
    if (!member || member.pending === true || member.user?.bot === true) continue;

    const connection = await refreshXboxConnection(user);
    if (!connection || connection.verified !== true || connection.revoked === true) continue;
    const gamertag = normalizeMinecraftGamertag(connection.name);
    if (!gamertag) continue;

    // Discord's Xbox connection account ID is the Xbox account identifier
    // (XUID). Convert it directly when present so whitelist sync does not
    // depend on the Geyser Global API's gamertag cache or Xbox lookup quota.
    // Older saved connections may not contain a usable numeric ID; keep the
    // Geyser lookup as a compatibility fallback for those records.
    const uuid = floodgateUuidFromXuid(connection.id) ||
      await resolveFloodgateUuid(gamertag, fetchImpl);
    if (!uuid) continue;
    players.set(uuid, { uuid, gamertag });
    if (players.size > 250) throw new Error('Minecraft agent manifest exceeded its 250-player safety limit.');
  }

  return {
    ok: true,
    version: 1,
    generatedAtMs: now(),
    players: [...players.values()].sort((a, b) => a.uuid.localeCompare(b.uuid)),
  };
}
