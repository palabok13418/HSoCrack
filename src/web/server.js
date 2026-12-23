import { createServer } from 'node:http';

const PAGE = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#101014">
  <meta name="description" content="The private HSoCrack member space.">
  <title>HSoCrack — Member Space</title>
  <style>
    :root { color-scheme: dark; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #101014; color: #f5f5f7; }
    * { box-sizing: border-box; }
    body { min-height: 100vh; margin: 0; display: grid; place-items: center; padding: 28px; background: radial-gradient(ellipse at 50% 0%, rgba(253,63,87,.16), transparent 48%), #101014; }
    main { width: min(100%, 720px); }
    .top { display: flex; align-items: center; gap: 12px; margin-bottom: 52px; color: #b8b8c0; font-size: 13px; letter-spacing: .08em; text-transform: uppercase; }
    .mark { width: 34px; height: 34px; display: grid; place-items: center; border-radius: 11px; color: white; background: linear-gradient(145deg,#ff526b,#d92349); font-weight: 800; letter-spacing: -.06em; box-shadow: 0 8px 30px rgba(253,63,87,.2); }
    .eyebrow { color: #ff7185; font-size: 12px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; }
    h1 { max-width: 620px; margin: 16px 0; font-size: clamp(42px, 8vw, 68px); line-height: .99; letter-spacing: -.065em; font-weight: 720; }
    .lead { max-width: 530px; color: #aaaab4; font-size: 17px; line-height: 1.7; }
    .features { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-top: 42px; }
    .feature { min-height: 132px; padding: 19px; border: 1px solid rgba(255,255,255,.09); border-radius: 18px; background: rgba(255,255,255,.035); }
    .feature strong { display: block; margin-bottom: 9px; font-size: 14px; }
    .feature span { color: #92929d; font-size: 12px; line-height: 1.55; }
    .bottom { display: flex; align-items: center; gap: 9px; margin-top: 34px; color: #83838d; font-size: 12px; }
    .dot { width: 7px; height: 7px; border-radius: 50%; background: #55d69e; box-shadow: 0 0 12px rgba(85,214,158,.55); }
    @media (max-width: 580px) { body { padding: 22px; } .top { margin-bottom: 42px; } .features { grid-template-columns: 1fr; } .feature { min-height: auto; } }
  </style>
</head>
<body>
  <main>
    <div class="top"><div class="mark">H</div><span>HSoCrack · Member Space</span></div>
    <div class="eyebrow">A private space for the server</div>
    <h1>Your people.<br>One shared space.</h1>
    <p class="lead">A private place for HSoCrack members to connect, message each other, and make their profile their own. The web service is online; member sign-in and messaging are the next build stages.</p>
    <section class="features" aria-label="Planned features">
      <div class="feature"><strong>Private messaging</strong><span>Member-to-member conversations within the approved group.</span></div>
      <div class="feature"><strong>Personal profiles</strong><span>Your own account details and profile presentation.</span></div>
      <div class="feature"><strong>Secure access</strong><span>Discord account linking, email sign-in, and passkeys.</span></div>
    </section>
    <div class="bottom"><span class="dot" aria-hidden="true"></span><span>Web service online</span></div>
  </main>
</body>
</html>`;

export function createWebServer() {
  return createServer((request, response) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    response.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    
    let pathname = '/';
    try {
      pathname = new URL(request.url || '/', 'http://localhost').pathname;
    } catch {
      response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Bad request');
      return;
    }

    if (pathname === '/healthz') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('Method not allowed');
        return;
      }
      response.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      response.end(request.method === 'HEAD' ? undefined : JSON.stringify({ ok: true, service: 'hsocrack-web' }));
      return;
    }

    if (pathname === '/' && (request.method === 'GET' || request.method === 'HEAD')) {
      response.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      response.end(request.method === 'HEAD' ? undefined : PAGE);
      return;
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Method not allowed');
      return;
    }

    response.writeHead(404, {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    response.end(request.method === 'HEAD' ? undefined : 'Not found');
  });
}

export async function startWebServer({
  port = process.env.PORT || 3000,
  host = '0.0.0.0',
} = {}) {
  const numericPort = Number(port);
  if (!Number.isInteger(numericPort) || numericPort < 0 || numericPort > 65535) {
    throw new Error('PORT must be an integer between 0 and 65535.');
  }
  if (typeof host !== 'string' || !host.trim()) {
    throw new Error('Web server host must be a non-empty address.');
  }

  const server = createWebServer();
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
    server.listen(numericPort, host);
  });

  const address = server.address();
  console.info(`[web] Listening on ${host}:${address.port} (PORT=${address.port}).`);
  return server;
}
