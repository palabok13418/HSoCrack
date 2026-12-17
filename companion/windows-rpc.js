import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DiscordIpcClient, buildRpcActivity } from './discord-ipc.js';

function readEnvFile(filePath) {
  try {
    const result = {};
    const contents = fs.readFileSync(filePath, 'utf8');
    for (const rawLine of contents.split('\n')) {
      const line = (rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine).trim();
      if (!line || line.startsWith('#')) continue;
      const separator = line.indexOf('=');
      if (separator < 1) continue;
      const key = line.slice(0, separator).trim();
      let value = line.slice(separator + 1).trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      result[key] = value;
    }
    return result;
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}

export function loadCompanionConfig(env = process.env) {
  const directory = path.dirname(fileURLToPath(import.meta.url));
  const fileValues = readEnvFile(path.join(directory, '.env'));
  const value = (key) => String(env[key] ?? fileValues[key] ?? '').trim();
  const feedUrl = value('RPC_FEED_URL');
  const token = value('RPC_COMPANION_TOKEN');
  const intervalMs = Math.max(1000, Math.min(15000, Number(value('RPC_POLL_INTERVAL_MS')) || 2500));
  if (!feedUrl) throw new Error('Set RPC_FEED_URL in companion/.env.');
  const parsed = new URL(feedUrl);
  if (parsed.protocol !== 'https:') throw new Error('RPC_FEED_URL must use HTTPS.');
  if (!token || token.length < 32) throw new Error('Set the same 32+ character RPC_COMPANION_TOKEN used by the hosted bot.');
  return { feedUrl: parsed.toString(), token, intervalMs };
}

export async function startCompanion() {
  if (process.platform !== 'win32') {
    throw new Error('This companion currently targets Windows Discord desktop IPC.');
  }
  const config = loadCompanionConfig();
  let rpc = null;
  let activeApplicationId = '';
  let lastPollError = '';

  const poll = async () => {
    try {
      const response = await fetch(config.feedUrl, {
        headers: {
          authorization: 'Bearer ' + config.token,
          accept: 'application/json',
        },
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) {
        throw new Error(response.status === 401
          ? 'The companion token does not match the FadeHost RPC_COMPANION_TOKEN.'
          : 'RPC feed returned HTTP ' + response.status + '.');
      }
      const state = await response.json();
      if (!state.ok || !state.applicationId) throw new Error('RPC feed returned an invalid state payload.');

      if (activeApplicationId !== state.applicationId) {
        rpc?.disconnect();
        rpc = new DiscordIpcClient({
          clientId: state.applicationId,
          onLog: (message) => console.log(message),
        });
        activeApplicationId = state.applicationId;
      }

      rpc.setActivity(buildRpcActivity(state));
      if (!rpc.connected) {
        const connected = await rpc.connectAny();
        if (!connected) {
          console.warn('[rpc] Discord desktop was not found. Open the Windows Discord app; the companion will keep retrying.');
        }
      }
      if (lastPollError) {
        console.log('[rpc] Hosted playback feed restored.');
        lastPollError = '';
      }
    } catch (error) {
      if (error.message !== lastPollError) {
        console.warn('[rpc] ' + error.message);
        lastPollError = error.message;
      }
    }
  };

  console.log('[rpc] BitChord desktop Rich Presence companion starting.');
  console.log('[rpc] Feed: ' + config.feedUrl);
  await poll();
  const timer = setInterval(() => { void poll(); }, config.intervalMs);

  const shutdown = () => {
    clearInterval(timer);
    rpc?.disconnect();
    console.log('[rpc] Companion stopped.');
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  return { poll, shutdown };
}

const entryPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (entryPath === import.meta.url) {
  startCompanion().catch((error) => {
    console.error('[rpc] ' + error.message);
    process.exitCode = 1;
  });
}
