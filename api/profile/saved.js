'use strict';

const { withApiHandler } = require('../../lib/withApiHandler');
const { parsePositiveInt, parseUuid } = require('../../lib/validators');
const { createProfileStudioService } = require('../../lib/profileStudioService');

const service = createProfileStudioService();

/**
 * GET / POST / DELETE /api/profile/saved
 * JWT-protected. Manages the authenticated writer's saved/bookmarked writings.
 */
module.exports = withApiHandler(
  async ({ method, auth, query, body }) => {
    if (method === 'GET') {
      const limit = parsePositiveInt(query.limit, 50, 1, 100, 'limit');
      const offset = parsePositiveInt(query.offset, 0, 0, 10000, 'offset');
      return service.getSavedWorks(auth.userId, { limit, offset });
    }

    const workId = parseUuid(body.workId || query.workId, 'workId');
    if (method === 'POST') {
      return service.saveWork(auth.userId, workId);
    }
    return service.removeSavedWork(auth.userId, workId);
  },
  { methods: ['GET', 'POST', 'DELETE'], bucket: 'profile-saved', limit: 60, windowMs: 60 * 1000, requireAuth: true }
);
