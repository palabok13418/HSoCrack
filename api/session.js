import { createVercelHandler } from '../src/web/vercel-handler.js';

// Exact Vercel function for /api/session.
// The shared handler normally removes Vercel's /api function prefix. Add one
// prefix here so its normalizer preserves the application's /api/session path.
export function createSessionFunction({ createHandler = createVercelHandler } = {}) {
  const handler = createHandler();
  return function sessionFunction(request, response) {
    const rawUrl = String(request.url || '/api/session');
    const queryAt = rawUrl.indexOf('?');
    const search = queryAt < 0 ? '' : rawUrl.slice(queryAt);
    request.url = '/api/api/session' + search;
    return handler(request, response);
  };
}

export default createSessionFunction();
