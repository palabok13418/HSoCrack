import { createVercelHandler } from '../../src/web/vercel-handler.js';

// Exact endpoint used by the sign-in button; avoid relying on the catch-all rewrite.
export default createVercelHandler();
