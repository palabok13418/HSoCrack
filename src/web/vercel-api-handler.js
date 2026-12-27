import { createVercelHandler } from './vercel-handler.js';

// Exact /api/* functions receive their public path with the leading /api
// intact. The shared handler removes Vercel's function namespace, so duplicate
// that prefix once to preserve the application's original API route.
export function createVercelApiHandler({ createHandler = createVercelHandler } = {}) {
  const handler = createHandler();
  return function vercelApiHandler(request, response) {
    const rawUrl = String(request.url || '/');
    const queryAt = rawUrl.indexOf('?');
    const pathname = queryAt < 0 ? rawUrl : rawUrl.slice(0, queryAt);
    if (pathname === '/api' || pathname.startsWith('/api/')) {
      request.url = '/api' + rawUrl;
    }
    return handler(request, response);
  };
}
