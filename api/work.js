'use strict';

const { withGetHandler } = require('../lib/withApiHandler');
const { ValidationError } = require('../lib/errors');
const { parseUuid, parseSearchTerm } = require('../lib/validators');
const { parseUrlFormType } = require('../lib/slug');
const { fetchWorkById, fetchWorkByPermalink } = require('../lib/worksService');

/**
 * GET /api/work?id=<uuid>
 *   OR
 * GET /api/work?poet=<poet_slug>&type=<ghazal|nazm|sher>&title=<title_slug>
 *
 * Returns a single published creation (with canonical share_path & share_url)
 * alongside its last 30 days of daily analytics.
 */
module.exports = withGetHandler(
  async ({ query }) => {
    if (query.id !== undefined && query.id !== '') {
      const id = parseUuid(query.id, 'id');
      return fetchWorkById(id);
    }

    const hasPermalinkParams =
      query.poet !== undefined || query.type !== undefined || query.title !== undefined;

    if (hasPermalinkParams) {
      const poet = parseSearchTerm(query.poet, 64);
      const title = parseSearchTerm(query.title, 120);
      if (!poet) {
        throw new ValidationError('Missing or invalid "poet" parameter for work URL lookup.');
      }
      if (!title) {
        throw new ValidationError('Missing or invalid "title" parameter for work URL lookup.');
      }
      const formCode = parseUrlFormType(query.type);
      return fetchWorkByPermalink({ poet, type: formCode, title });
    }

    const id = parseUuid(query.id, 'id');
    return fetchWorkById(id);
  },
  { bucket: 'work-detail', limit: 60, windowMs: 60 * 1000 }
);
