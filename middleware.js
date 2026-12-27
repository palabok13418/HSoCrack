import { next } from '@vercel/functions';

const ALLOWED_METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'DELETE']);

function getAllowedOrigin(requestOrigin, env = process.env) {
  const supplied = String(requestOrigin || '').trim();
  if (!supplied) return '';

  let parsedOrigin;
  try {
    const parsed = new URL(supplied);
    if (parsed.protocol !== 'https:' || parsed.origin !== supplied ||
        parsed.username || parsed.password) return '';
    parsedOrigin = parsed.origin;
  } catch {
    return '';
  }

  const allowed = new Set();
  for (const value of String(env.WEB_FRONTEND_ORIGINS || '').split(',')) {
    const candidate = value.trim();
    if (!candidate) continue;
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === 'https:' && parsed.origin === candidate &&
          !parsed.username && !parsed.password) {
        allowed.add(parsed.origin);
      }
    } catch {}
  }

  const frontendUrl = String(env.WEB_FRONTEND_URL || '').trim();
  if (frontendUrl) {
    try {
      const parsed = new URL(frontendUrl);
      if (parsed.protocol === 'https:' && !parsed.username && !parsed.password) {
        allowed.add(parsed.origin);
      }
    } catch {}
  }

  return allowed.has(parsedOrigin) ? parsedOrigin : '';
}

function validHeaderNames(value) {
  if (!value) return true;
  return value.split(',').every((item) =>
    /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(item.trim())
  );
}

function withCorsHeaders(response, origin) {
  const headers = new Headers(response.headers);
  // Preserve multiple Set-Cookie values while cloning a streamed response.
  const cookies = typeof response.headers.getSetCookie === 'function'
    ? response.headers.getSetCookie()
    : [];
  if (cookies.length) {
    headers.delete('set-cookie');
    for (const cookie of cookies) headers.append('set-cookie', cookie);
  }
  headers.set('Access-Control-Allow-Origin', origin);
  headers.set('Access-Control-Allow-Credentials', 'true');
  headers.set('Access-Control-Expose-Headers', 'Content-Type, Content-Length, Cache-Control');
  headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
  headers.append('Vary', 'Origin');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export async function handleCorsRequest(request, env = process.env, continueRequest = next) {
  const origin = getAllowedOrigin(request.headers.get('origin'), env);
  if (request.method.toUpperCase() !== 'OPTIONS') {
    const response = await continueRequest();
    return origin ? withCorsHeaders(response, origin) : response;
  }

  const requestedMethod = String(
    request.headers.get('access-control-request-method') || '',
  ).trim().toUpperCase();
  const requestedHeaders = String(
    request.headers.get('access-control-request-headers') || '',
  ).trim();

  if (!origin || !ALLOWED_METHODS.has(requestedMethod) ||
      !validHeaderNames(requestedHeaders)) {
    return new Response(null, {
      status: 403,
      headers: {
        'Cache-Control': 'no-store',
        'Vary': 'Origin',
      },
    });
  }

  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Methods': 'GET, HEAD, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': requestedHeaders || 'Accept, Content-Type, Authorization',
      'Access-Control-Max-Age': '600',
      'Access-Control-Expose-Headers': 'Content-Type, Content-Length, Cache-Control',
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'Vary': 'Origin',
      'Cache-Control': 'no-store',
    },
  });
}

export default function middleware(request) {
  return handleCorsRequest(request);
}

export const config = {
  matcher: '/:path*',
};
