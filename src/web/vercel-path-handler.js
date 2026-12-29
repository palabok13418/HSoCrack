import { createVercelHandler } from './vercel-handler.js';

function routeSegment(value) {
  if (
    Array.isArray(value) ||
    typeof value !== 'string' ||
    !value ||
    value === '.' ||
    value === '..' ||
    value.includes('/') ||
    value.includes('\\') ||
    Array.from(value).some((character) => character.charCodeAt(0) < 32)
  ) {
    return '';
  }
  return encodeURIComponent(value);
}

export function createVercelPathHandler({
  segmentNames = ['first'],
  createHandler = createVercelHandler,
} = {}) {
  if (!Array.isArray(segmentNames) || segmentNames.length < 1 || segmentNames.length > 5 ||
      segmentNames.some((name) => !/^[A-Za-z][A-Za-z0-9_]*$/.test(name))) {
    throw new TypeError('Vercel route segment names must contain one to four valid parameter names.');
  }

  let handler = null;
  return function vercelPathHandler(request, response) {
    const segments = segmentNames.map((name) => routeSegment(request.query?.[name]));
    if (segments.some((segment) => !segment)) {
      response.writeHead(400, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      response.end('{"ok":false,"error":"INVALID_ROUTE"}');
      return;
    }

    const rawUrl = String(request.url || '/');
    const queryAt = rawUrl.indexOf('?');
    const search = queryAt < 0 ? '' : rawUrl.slice(queryAt);
    // Rebuild the rewritten function path from Vercel's matched route params.
    // This works whether Vercel exposes the original URL or the rewrite target.
    request.url = '/api/' + segments.join('/') + search;
    handler ||= createHandler();
    return handler(request, response);
  };
}
