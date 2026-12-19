'use strict';

const { withApiHandler } = require('../../withApiHandler');
const { parsePositiveInt } = require('../../validators');
const { createProfileStudioService } = require('../../profileStudioService');

const service = createProfileStudioService();

/**
 * GET / POST / DELETE /api/profile/works
 * JWT-protected. Lists, publishes, or removes writings owned by the authenticated writer.
 */
module.exports = withApiHandler(
  async ({ method, auth, query, body }) => {
    if (method === 'GET') {
      const limit = parsePositiveInt(query.limit, 50, 1, 100, 'limit');
      const offset = parsePositiveInt(query.offset, 0, 0, 10000, 'offset');
      return service.getPublishedWorks(auth.userId, { limit, offset });
    }

    if (method === 'POST') {
      return service.publishWork(auth.userId, body);
    }

    const workId = query.id || (body && body.id);
    return service.deletePublishedWork(auth.userId, workId);
  },
  { methods: ['GET', 'POST', 'DELETE'], bucket: 'profile-works', limit: 60, windowMs: 60 * 1000, requireAuth: true }
);
