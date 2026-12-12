'use strict';

const { withGetHandler } = require('../lib/withApiHandler');
const { parseSearchTerm, parsePositiveInt } = require('../lib/validators');
const { searchWritersAndWorks } = require('../lib/worksService');

/**
 * GET /api/search?q=<term>
 * Powers live search suggestions returning matching independent writers and works.
 */
module.exports = withGetHandler(
  async ({ query }) => {
    const q = parseSearchTerm(query.q, 100);
    const writerLimit = parsePositiveInt(query.writerLimit, 5, 1, 15, 'writerLimit');
    const workLimit = parsePositiveInt(query.workLimit, 8, 1, 20, 'workLimit');

    return searchWritersAndWorks(q, writerLimit, workLimit);
  },
  { bucket: 'search', limit: 45, windowMs: 60 * 1000 }
);
