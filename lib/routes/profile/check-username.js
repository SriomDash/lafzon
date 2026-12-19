'use strict';

const { withApiHandler } = require('../../withApiHandler');
const { verifyRequestAuth } = require('../../authService');
const { createProfileStudioService } = require('../../profileStudioService');

const service = createProfileStudioService();

/**
 * GET /api/profile/check-username?username=<candidate>
 * Checks if a handle is valid and available (excluding the signed-in user when a JWT is provided).
 */
module.exports = withApiHandler(
  async ({ req, query }) => {
    let currentUserId = null;
    try {
      const auth = await verifyRequestAuth(req);
      currentUserId = auth.userId;
    } catch (_err) {
      currentUserId = null;
    }
    return service.checkUsernameAvailability(query.username, currentUserId);
  },
  { methods: ['GET'], bucket: 'profile-username-check', limit: 60, windowMs: 60 * 1000, requireAuth: false }
);
