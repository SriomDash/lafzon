'use strict';

const { withApiHandler } = require('../../lib/withApiHandler');
const { exchangeOAuthForSession } = require('../../lib/authService');
const { buildSessionCookieHeader } = require('../../lib/jwt');

/**
 * POST /api/auth/session
 * Exchanges a Google OAuth PKCE code (or Supabase access token) for a signed
 * Lafzon HS256 Session JWT, provisions/loads the writer profile, and sets an
 * HttpOnly session cookie.
 */
module.exports = withApiHandler(
  async ({ req, res, body }) => {
    const session = await exchangeOAuthForSession({
      code: body.code,
      codeVerifier: body.codeVerifier,
      accessToken: body.accessToken,
      refreshToken: body.refreshToken
    });

    res.setHeader('Set-Cookie', buildSessionCookieHeader(session.token, session.expiresIn, req));
    return session;
  },
  { methods: ['POST'], bucket: 'auth-session', limit: 20, windowMs: 60 * 1000 }
);
