import { createVercelHandler } from '../../../../src/web/vercel-handler.js';

// Handles the Activity media endpoints, which have four route segments after
// the function prefix once Vercel's public-path rewrite is applied.
export default createVercelHandler();
