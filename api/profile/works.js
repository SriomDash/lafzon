'use strict';

const { withApiHandler } = require('../../lib/withApiHandler');
const { parsePositiveInt } = require('../../lib/validators');
const { createProfileStudioService } = require('../../lib/profileStudioService');

const service = createProfileStudioService();

/**
 * GET /api/profile/works
 * JWT-protected. Returns all writings published by the authenticated writer
 * along with canonical unique share URLs.
 */
module.exports = withApiHandler(
  async ({ auth, query }) => {
    const limit = parsePositiveInt(query.limit, 50, 1, 100, 'limit');
    const offset = parsePositiveInt(query.offset, 0, 0, 10000, 'offset');
    return service.getPublishedWorks(auth.userId, { limit, offset });
  },
  { methods: ['GET'], bucket: 'profile-works', limit: 60, windowMs: 60 * 1000, requireAuth: true }
);
