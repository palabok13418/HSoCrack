# HSoCrack Fabric Connector

Server-side Fabric companion mod for the HSoCrack Discord bot. It synchronizes only verified Xbox-linked Discord members into the local Floodgate/vanilla UUID whitelist.

## Requirements

- Minecraft Java server **26.4.1** with Fabric Loader **0.20.1+** and Fabric API **0.170.1+26.4.1**.
- Java **25 or newer**.
- Current Geyser-Fabric and Floodgate-Fabric builds compatible with Java 26.4.1.
- The HSoCrack Vercel backend configured with a private `MINECRAFT_AGENT_TOKEN`.

This build targets Minecraft 26.4.1. Do not install it on a different Minecraft version; the server version must match the mod's declared dependency.

## Install

1. Stop the server and back up `whitelist.json`.
2. Put the built `hsocrack-fabric-connector-*.jar` in the server's `mods/` folder beside Geyser-Fabric and Floodgate-Fabric.
3. Start the server once. The mod creates `config/hsocrack-connector.json`.
4. Stop the server and edit that file. Keep the API URL unchanged and set the private token:
   ```json
   {
     "apiUrl": "https://hsocrack.vercel.app/minecraft/agent/manifest",
     "token": "PASTE_THE_PRIVATE_MINECRAFT_AGENT_TOKEN_HERE",
     "pollIntervalSeconds": 60
   }
   ```
5. Restart the server. The console should report that outbound HTTPS whitelist sync is enabled.

No additional hosting port, RCON setting, RCON password, plugin, or client-side mod is needed. The connector initiates HTTPS requests from the server to HSoCrack.

## Safety behavior

- The manifest includes only players with a verified Discord-linked Xbox connection who are still members of the configured Discord server.
- A temporary Discord or Geyser API failure invalidates the whole manifest. The mod leaves the current whitelist unchanged rather than applying partial data.
- Only UUIDs in successful manifests are eligible. It does not guess UUIDs from gamertags.
- It tracks entries it actually added in `config/hsocrack-connector-state.json`. Entries already present before the connector added them are left unmanaged and are never removed by it.
- When a previously connector-managed account loses eligibility, its managed UUID entry is removed.
- The vanilla Minecraft whitelist is enabled only after at least one eligible Bedrock entry is present. This global whitelist also affects Java players; keep Java players who need access on the whitelist manually.
- The separate MC Server Status announcements remain disabled until the whitelist launch is verified.

## Private token

Generate a unique random token (at least 40 characters), set it as `MINECRAFT_AGENT_TOKEN` in Vercel, and copy the same value into the local Fabric config file. This is separate from `MINECRAFT_SYNC_TOKEN`, which stays private to Vercel and Kravn. Never commit either value or paste it into Discord.

## Build

The GitHub Actions workflow builds against Minecraft 26.4.1 with Java 25 and uploads the distributable remapped JAR as an artifact. For a local build, use Java 25 and Gradle 9.9.0 or newer:

```bash
gradle build
```

The distributable remapped JAR is in `build/libs/` (the file without `-sources` or `-dev` in its name).
