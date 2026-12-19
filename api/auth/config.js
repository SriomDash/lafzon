'use strict';

const { withGetHandler } = require('../../lib/withApiHandler');
const { getPublicAuthConfig } = require('../../lib/authService');

/**
 * GET /api/auth/config
 * Returns safe public OAuth configuration (supabaseUrl, publishableKey, Google provider)
 * for browser sign-in without exposing any server secrets.
 */
module.exports = withGetHandler(
  async () => getPublicAuthConfig(),
  { bucket: 'auth-config', limit: 60, windowMs: 60 * 1000 }
);
