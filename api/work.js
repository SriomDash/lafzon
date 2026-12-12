'use strict';

const { withGetHandler } = require('../lib/withApiHandler');
const { parseUuid } = require('../lib/validators');
const { fetchWorkById } = require('../lib/worksService');

/**
 * GET /api/work?id=<uuid>
 * Returns a single published creation alongside its last 30 days of daily analytics.
 */
module.exports = withGetHandler(
  async ({ query }) => {
    const id = parseUuid(query.id, 'id');
    return fetchWorkById(id);
  },
  { bucket: 'work-detail', limit: 60, windowMs: 60 * 1000 }
);
