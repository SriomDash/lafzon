'use strict';

const { withGetHandler } = require('../lib/withApiHandler');
const { parseSearchTerm, parseFormCode, parsePositiveInt } = require('../lib/validators');
const { searchPoetsWithWritingsIndex } = require('../lib/worksService');

/**
 * GET /api/poets
 * Searches poets by name (?q=) or fetches one poet (?username=), returning ONLY:
 * poet name, image (avatar_url), description (bio), and a clickable list of
 * their writings (titles & metadata — never full writing bodies).
 * Readers click any writing to fetch full verse details via GET /api/work?id=<uuid>.
 */
module.exports = withGetHandler(
  async ({ query }) => {
    const q = parseSearchTerm(query.q, 100);
    const username = parseSearchTerm(query.username, 64);
    const form = parseFormCode(query.form);
    const limit = parsePositiveInt(query.limit, 10, 1, 30, 'limit');
    const offset = parsePositiveInt(query.offset, 0, 0, 10000, 'offset');

    return searchPoetsWithWritingsIndex({ q, username, form, limit, offset });
  },
  { bucket: 'poets', limit: 60, windowMs: 60 * 1000 }
);
