'use strict';

const { withApiHandler } = require('../../lib/withApiHandler');
const { updateWriterProfile } = require('../../lib/authService');

/**
 * PATCH /api/auth/profile
 * Protected by JWT verification. Updates the authenticated writer's pen_name and bio.
 */
module.exports = withApiHandler(
  async ({ auth, body }) => updateWriterProfile(auth.userId, {
    pen_name: body.pen_name,
    bio: body.bio
  }),
  { methods: ['PATCH'], bucket: 'auth-profile', limit: 30, windowMs: 60 * 1000, requireAuth: true }
);
