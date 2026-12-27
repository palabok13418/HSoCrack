import { createVercelHandler } from '../../../src/web/vercel-handler.js';

// Handles three-segment routes, including /api/api/{namespace}/{resource}
// after the public-path rewrite has added Vercel's function prefix.
export default createVercelHandler();
