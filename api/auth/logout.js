'use strict';

const { withApiHandler } = require('../../lib/withApiHandler');
const { buildSessionCookieHeader } = require('../../lib/jwt');

/**
 * POST /api/auth/logout
 * Clears the HttpOnly Lafzon session cookie cleanly.
 */
module.exports = withApiHandler(
  async ({ req, res }) => {
    res.setHeader('Set-Cookie', buildSessionCookieHeader('', 0, req));
    return { signedOut: true };
  },
  { methods: ['POST'], bucket: 'auth-logout', limit: 30, windowMs: 60 * 1000 }
);
