'use strict';

const { withGetHandler } = require('../lib/withApiHandler');
const { parsePositiveInt } = require('../lib/validators');
const { fetchShowcases } = require('../lib/worksService');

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
