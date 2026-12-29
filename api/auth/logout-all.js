import { createVercelHandler } from '../../src/web/vercel-handler.js';

// Exact Vercel function for revoking every web session for the signed-in account.
export default createVercelHandler();
