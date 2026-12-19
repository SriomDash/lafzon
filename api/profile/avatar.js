'use strict';

const { withApiHandler } = require('../../lib/withApiHandler');
const { createProfileStudioService } = require('../../lib/profileStudioService');

const service = createProfileStudioService();

/**
 * POST /api/profile/avatar
 * JWT-protected. Accepts a base64 image data URL (JPEG/PNG/WebP/GIF, magic-byte verified),
 * uploads to Supabase Storage or compact inline fallback, and updates `profiles.avatar_url`.
 */
module.exports = withApiHandler(
  async ({ auth, body }) => service.uploadAvatar(auth.userId, body.dataUrl),
  {
    methods: ['POST'],
    bucket: 'profile-avatar',
    limit: 15,
    windowMs: 60 * 1000,
    requireAuth: true,
    maxBodyBytes: 3 * 1024 * 1024
  }
);
