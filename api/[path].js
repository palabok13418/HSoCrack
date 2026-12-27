import { createVercelHandler } from '../src/web/vercel-handler.js';

// Plain Vercel Functions support one dynamic path segment per bracket pair.
// Nested endpoints are handled by the depth-specific functions alongside this file.
export default createVercelHandler();
