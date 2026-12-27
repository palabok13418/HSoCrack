import { createVercelHandler } from '../../src/web/vercel-handler.js';

// Plain Vercel Functions only support one dynamic segment per bracket pair.
// This route receives rewrites with two path segments after /api/.
export default createVercelHandler();
