'use strict';

const { withGetHandler } = require('../lib/withApiHandler');
const {
  parseFormCode,
  parseSort,
  parsePositiveInt,
  parseSearchTerm
} = require('../lib/validators');
const { fetchWorks } = require('../lib/worksService');

/**
 * GET /api/works
 * Paginated Diwan feed with optional ?form, ?writer, ?q, ?sort, ?limit, ?offset.
 */
module.exports = withGetHandler(
  async ({ query }) => {
    const form = parseFormCode(query.form);
    const writer = parseSearchTerm(query.writer, 64);
    const q = parseSearchTerm(query.q, 100);
    const sort = parseSort(query.sort);
    const limit = parsePositiveInt(query.limit, 20, 1, 50, 'limit');
    const offset = parsePositiveInt(query.offset, 0, 0, 10000, 'offset');

    return fetchWorks({ form, writer, q, sort, limit, offset });
  },
  { bucket: 'works', limit: 60, windowMs: 60 * 1000 }
);
