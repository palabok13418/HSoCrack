import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { applyText2WavPatch } from './patch-text2wav.js';
import { ensureBundledFfmpeg } from './ensure-ffmpeg.js';

const root = process.cwd();

// This process is the persistent Discord-bot runtime only. The member website
// runs separately on Vercel and stores account/session data in Supabase; never
// launch this long-running voice process from a Vercel Function.
const healthServer = createServer((request, response) => {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');

  if (request.url === '/healthz' && (request.method === 'GET' || request.method === 'HEAD')) {
    response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    response.end(request.method === 'HEAD'
      ? undefined
      : JSON.stringify({ ok: true, service: 'hsocrack-bot' }));
    return;
  }

  response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  response.end(request.method === 'HEAD' ? undefined : 'Not found');
});

const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  throw new Error('PORT must be an integer between 0 and 65535.');
}
await new Promise((resolve, reject) => {
  const onError = (error) => {
    healthServer.off('listening', onListening);
    reject(error);
  };
  const onListening = () => {
    healthServer.off('error', onError);
    resolve();
  };
  healthServer.once('error', onError);
  healthServer.once('listening', onListening);
  healthServer.listen(port, '0.0.0.0');
});
console.info('[runtime] Bot health endpoint listening on 0.0.0.0:' + port + '.');

const env = { ...process.env };
try {
  await applyText2WavPatch();
} catch (error) {
  console.error(`[runtime] Could not prepare text2wav WASM loader: ${error.message}`);
  healthServer.close();
  process.exit(1);
}

const ffmpegPath = await ensureBundledFfmpeg({ root, env });
if (!ffmpegPath) {
  console.error('[runtime] FFmpeg setup failed. See the [ffmpeg] error above; refusing to start a bot that cannot play audio.');
  healthServer.close();
  process.exit(1);
}

if (process.platform === 'linux') {
  const platformPackage = process.arch === 'arm64'
    ? 'sherpa-onnx-linux-arm64'
    : process.arch === 'x64'
      ? 'sherpa-onnx-linux-x64'
      : null;
  const libraryDirs = [
    platformPackage ? path.join(root, 'node_modules', platformPackage) : null,
    path.join(root, 'node_modules', 'sherpa-onnx-node', 'lib'),
  ].filter((dir) => dir && fs.existsSync(dir));

  if (libraryDirs.length) {
    env.LD_LIBRARY_PATH = [...libraryDirs, env.LD_LIBRARY_PATH]
      .filter(Boolean)
      .join(path.delimiter);
  }
}

const entry = path.join(root, 'src', 'index.js');
const child = spawn(process.execPath, [entry], { stdio: 'inherit', env });

let stopping = false;
function stop(signal) {
  if (stopping) return;
  stopping = true;
  healthServer.close();
  child.kill(signal);
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => stop(signal));
}

child.on('error', (error) => {
  console.error(`[runtime] Could not start bot process: ${error.message}`);
  healthServer.close();
  process.exitCode = 1;
});

child.on('exit', (code, signal) => {
  // Do not leave Render's health check green if the Discord bot has stopped.
  healthServer.close();
  if (signal) {
    console.error(`[runtime] Bot process exited after ${signal}.`);
    process.exitCode = 1;
  } else {
    process.exitCode = code ?? 1;
  }
});
