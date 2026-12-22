import { createServer } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_DIST_DIR = fileURLToPath(new URL('../../activity/app/dist/', import.meta.url));

const MIME_TYPES = new Map([
  ['.css', 'text/css; charset=utf-8'],
  ['.html', 'text/html; charset=utf-8'],
  ['.ico', 'image/x-icon'],
  ['.jpeg', 'image/jpeg'],
  ['.jpg', 'image/jpeg'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.mp3', 'audio/mpeg'],
  ['.mp4', 'video/mp4'],
  ['.png', 'image/png'],
  ['.svg', 'image/svg+xml'],
  ['.txt', 'text/plain; charset=utf-8'],
  ['.wasm', 'application/wasm'],
  ['.webm', 'video/webm'],
  ['.webp', 'image/webp'],
  ['.woff2', 'font/woff2'],
  ['.xml', 'application/xml; charset=utf-8'],
]);

function isInsideDirectory(directory, filePath) {
  const relative = path.relative(directory, filePath);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

function isHashedAsset(filePath) {
  return /[.-][a-z0-9_-]{8,}\.(?:js|css|woff2|svg|png|webp)$/i.test(path.basename(filePath));
}

function sendText(response, status, message) {
  const body = Buffer.from(message);
  response.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(body);
}

export function createActivityServer({ distDir = DEFAULT_DIST_DIR } = {}) {
  const root = path.resolve(distDir);
  const indexPath = path.join(root, 'index.html');
  if (!fs.existsSync(indexPath) || !fs.statSync(indexPath).isFile()) {
    throw new Error('Prebuilt BitChord Activity files are missing. GitHub Actions must publish activity/app/dist before this server can serve the Activity.');
  }

  return createServer((request, response) => {
    const method = request.method || 'GET';
    if (method !== 'GET' && method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD', 'Cache-Control': 'no-store' });
      response.end();
      return;
    }

    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url || '/', 'http://localhost').pathname);
    } catch {
      sendText(response, 400, 'Bad request');
      return;
    }

    if (pathname === '/healthz') {
      const body = Buffer.from('ok');
      response.writeHead(200, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Length': body.length,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      response.end(method === 'HEAD' ? undefined : body);
      return;
    }

    const requested = path.resolve(root, '.' + pathname);
    if (!isInsideDirectory(root, requested)) {
      sendText(response, 400, 'Invalid path');
      return;
    }

    let filePath = requested;
    try {
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, 'index.html');
      }
      if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
        if (path.extname(pathname)) {
          sendText(response, 404, 'Not found');
          return;
        }
        filePath = indexPath;
      }

      const body = fs.readFileSync(filePath);
      const isHtml = path.basename(filePath) === 'index.html';
      response.writeHead(200, {
        'Content-Type': MIME_TYPES.get(path.extname(filePath).toLowerCase()) || 'application/octet-stream',
        'Content-Length': body.length,
        'Cache-Control': isHtml ? 'no-store' : isHashedAsset(filePath) ? 'public, max-age=31536000, immutable' : 'public, max-age=300',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'X-Content-Type-Options': 'nosniff',
      });
      response.end(method === 'HEAD' ? undefined : body);
    } catch (error) {
      console.error('[activities] Static file read failed:', error);
      sendText(response, 500, 'Unable to serve Activity file');
    }
  });
}

export async function startActivityServer({ port = process.env.PORT || 3000, host = '0.0.0.0', distDir = DEFAULT_DIST_DIR } = {}) {
  const server = createActivityServer({ distDir });
  const parsedPort = Number.parseInt(String(port), 10);
  if (!Number.isInteger(parsedPort) || parsedPort < 0 || parsedPort > 65535) {
    throw new Error('The Activities server port must be between 0 and 65535.');
  }

  await new Promise((resolve, reject) => {
    const onError = (error) => {
      server.off('listening', onListening);
      reject(error);
    };
    const onListening = () => {
      server.off('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(parsedPort, host);
  });

  return server;
}
