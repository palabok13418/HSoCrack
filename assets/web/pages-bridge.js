// HSoCrack's static GitHub Pages frontend calls the private Node.js API on Vercel.
(() => {
  const apiOrigin = '__HSO_API_ORIGIN__'.replace(/\/$/, '');
  window.HSO_API_ORIGIN = apiOrigin;
  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input, init = {}) => {
    if (typeof input === 'string' && input.startsWith('/api/')) {
      input = apiOrigin + input;
      const credentials = init.credentials === 'omit' ? 'omit' : 'include';
      init = { ...init, credentials };
    }
    return nativeFetch(input, init);
  };
})();
