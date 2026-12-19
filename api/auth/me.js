'use strict';

const { withApiHandler } = require('../../lib/withApiHandler');
const { getWriterSessionSummary } = require('../../lib/authService');

/**
 * GET /api/auth/me
 * Protected by JWT verification (Authorization: Bearer <jwt> or HttpOnly cookie).
 * Returns the authenticated writer's profile and synced stats.
 */
module.exports = withApiHandler(
  async ({ auth }) => getWriterSessionSummary(auth.userId, auth),
  { methods: ['GET'], bucket: 'auth-me', limit: 60, windowMs: 60 * 1000, requireAuth: true }
);
