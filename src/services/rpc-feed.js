import { createServer } from 'node:http';
import { timingSafeEqual } from 'node:crypto';

export function bearerTokenMatches(header, token) {
  if (typeof header !== 'string' || !token) return false;
  const prefix = 'Bearer ';
  if (header.slice(0, prefix.length).toLowerCase() !== prefix.toLowerCase()) return false;
  const supplied = Buffer.from(header.slice(prefix.length), 'utf8');
  const expected = Buffer.from(token, 'utf8');
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

function sendJson(response, status, value) {
  const body = Buffer.from(JSON.stringify(value));
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': body.length,
    'cache-control': 'no-store, no-cache, must-revalidate',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
  });
  response.end(body);
}

export class RpcFeedServer {
  constructor({ presence, token, port = 3000, host = '0.0.0.0' }) {
    if (!presence || typeof presence.getCompanionState !== 'function') {
      throw new TypeError('RpcFeedServer requires a RichPresenceService.');
    }
    if (!token || token.length < 32) {
      throw new Error('RPC_COMPANION_TOKEN must contain at least 32 characters.');
    }
    this.presence = presence;
    this.token = token;
    this.port = port;
    this.host = host;
    this.server = null;
  }

  async start() {
    if (this.server) return this.server.address();
    this.server = createServer((request, response) => {
      if (request.method !== 'GET') {
        response.setHeader('allow', 'GET');
        return sendJson(response, 405, { ok: false, error: 'method_not_allowed' });
      }
      const pathname = new URL(request.url || '/', 'http://localhost').pathname;
      if (pathname !== '/rpc/state') {
        return sendJson(response, 404, { ok: false, error: 'not_found' });
      }
      if (!bearerTokenMatches(request.headers.authorization, this.token)) {
        return sendJson(response, 401, { ok: false, error: 'unauthorized' });
      }
      try {
        return sendJson(response, 200, this.presence.getCompanionState());
      } catch (error) {
        console.error('[rpc-feed] Could not serialize playback state: ' + error.message);
        return sendJson(response, 500, { ok: false, error: 'state_unavailable' });
      }
    });

    await new Promise((resolve, reject) => {
      const onError = (error) => {
        this.server?.off('listening', onListening);
        reject(error);
      };
      const onListening = () => {
        this.server?.off('error', onError);
        resolve();
      };
      this.server.once('error', onError);
      this.server.once('listening', onListening);
      this.server.listen(this.port, this.host);
    });
    const address = this.server.address();
    console.info('[rpc-feed] Desktop companion feed listening on ' + this.host + ':' + address.port + '.');
    return address;
  }

  async close() {
    if (!this.server?.listening) return;
    const server = this.server;
    this.server = null;
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}
