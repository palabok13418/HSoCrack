import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ACTIVITY_HTML_PATH = fileURLToPath(new URL('../../public/index.html', import.meta.url));
const ACTIVITY_HTML = readFileSync(ACTIVITY_HTML_PATH, 'utf8');
const ACTIVITY_CSP = "default-src 'none'; frame-src https://bitchord-8bw.pages.dev; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'";

export function createActivityServer() {
  return createServer((request, response) => {
    const method = request.method || 'GET';
    if (method !== 'GET' && method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD', 'Cache-Control': 'no-store' });
      response.end();
      return;
    }

    let pathname;
    try {
      pathname = new URL(request.url || '/', 'http://localhost').pathname;
    } catch {
      response.writeHead(400, { 'Cache-Control': 'no-store' });
      response.end('Bad request');
      return;
    }

    if (pathname === '/healthz') {
      response.writeHead(200, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      response.end(method === 'HEAD' ? undefined : 'ok');
      return;
    }

    if (pathname !== '/' && pathname !== '/index.html' && pathname !== '/activities' && pathname !== '/activities/') {
      response.writeHead(404, { 'Cache-Control': 'no-store' });
      response.end('Not found');
      return;
    }

    response.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': Buffer.byteLength(ACTIVITY_HTML),
      'Cache-Control': 'no-store',
      'Content-Security-Policy': ACTIVITY_CSP,
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Content-Type-Options': 'nosniff',
    });
    response.end(method === 'HEAD' ? undefined : ACTIVITY_HTML);
  });
}

export async function startActivityServer({ port = process.env.PORT || 3000, host = '0.0.0.0' } = {}) {
  const server = createActivityServer();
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
