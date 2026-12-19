'use strict';

const { withGetHandler } = require('../withApiHandler');
const { parseSearchTerm, parsePositiveInt } = require('../validators');
const { fetchWriters } = require('../worksService');

/**
 * GET /api/writers
 * Lists independent writers (?q, ?limit, ?offset) or returns one writer + works (?username).
 */
module.exports = withGetHandler(
  async ({ query }) => {
    const username = parseSearchTerm(query.username, 32);
    const q = parseSearchTerm(query.q, 100);
    const limit = parsePositiveInt(query.limit, 20, 1, 50, 'limit');
    const offset = parsePositiveInt(query.offset, 0, 0, 10000, 'offset');

    return fetchWriters({ username, q, limit, offset });
  },
  { bucket: 'writers', limit: 60, windowMs: 60 * 1000 }
);
