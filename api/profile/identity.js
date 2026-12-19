'use strict';

const { withApiHandler } = require('../../lib/withApiHandler');
const { createProfileStudioService } = require('../../lib/profileStudioService');
const { buildSessionCookieHeader } = require('../../lib/jwt');

const service = createProfileStudioService();

/**
 * PATCH /api/profile/identity
 * JWT-protected. Updates username (enforcing uniqueness with 409 Conflict), pen_name, and bio.
 * Re-signs the Lafzon HS256 JWT and refreshes the HttpOnly session cookie with updated claims.
 */
module.exports = withApiHandler(
  async ({ req, res, auth, body }) => {
    const result = await service.updateIdentity(
      auth.userId,
      {
        username: body.username,
        pen_name: body.pen_name,
        bio: body.bio
      },
      auth
    );
    res.setHeader('Set-Cookie', buildSessionCookieHeader(result.token, result.expiresIn, req));
    return result;
  },
  { methods: ['PATCH'], bucket: 'profile-identity', limit: 25, windowMs: 60 * 1000, requireAuth: true }
);
