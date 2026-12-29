import { createVercelPathHandler } from '../../../../../src/web/vercel-path-handler.js';

export default createVercelPathHandler({
  segmentNames: ['first', 'second', 'third', 'fourth', 'fifth'],
});
