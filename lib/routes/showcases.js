'use strict';

const { withGetHandler } = require('../withApiHandler');
const { parsePositiveInt } = require('../validators');
const { fetchShowcases } = require('../worksService');

/**
 * GET /api/showcases
 * Returns Most Liked Shayari, Most Liked Ghazal, and Lafzon Choice (default 5 slides each).
 */
module.exports = withGetHandler(
  async ({ query }) => {
    const limit = parsePositiveInt(query.limit, 5, 1, 10, 'limit');
    return fetchShowcases(limit);
  },
  { bucket: 'showcases', limit: 60, windowMs: 60 * 1000 }
);
