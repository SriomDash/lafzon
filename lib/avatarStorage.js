'use strict';

const { getSupabaseSecretClient } = require('./supabaseClient');
const { ValidationError, DatabaseError } = require('./errors');

/**
 * DIP Storage Adapter for writer avatars.
 * Attempts Supabase Storage (`avatars` bucket) first; if the bucket is unavailable
 * or not yet created, falls back to storing a verified compact data URL (<= 250 KB)
 * directly in `profiles.avatar_url` so image upload works out of the box.
 */
const DEFAULT_BUCKET = 'avatars';
const MAX_INLINE_DATA_URL_BYTES = 250 * 1024;

function createAvatarStorage(options = {}) {
  const bucket = options.bucket || DEFAULT_BUCKET;
  const getAdminClient = options.getAdminClient || getSupabaseSecretClient;

  return {
    async uploadAvatar({ userId, buffer, contentType, extension, dataUrl }) {
      const objectPath = `${userId}/avatar-${Date.now()}.${extension}`;

      try {
        const client = getAdminClient();
        if (client && client.storage && typeof client.storage.from === 'function') {
          const storageRef = client.storage.from(bucket);
          const uploadRes = await storageRef.upload(objectPath, buffer, {
            contentType,
            upsert: true,
            cacheControl: '3600'
          });
          if (!uploadRes.error) {
            const pub = storageRef.getPublicUrl(objectPath);
            if (pub && pub.data && pub.data.publicUrl) {
              return { url: pub.data.publicUrl, storage: 'supabase_storage' };
            }
          }
        }
      } catch (_storageErr) {
        // Fall through cleanly to compact inline data URL fallback
      }

      if (dataUrl && buffer.length <= MAX_INLINE_DATA_URL_BYTES) {
        return { url: dataUrl, storage: 'inline_data_url' };
      }

      if (buffer.length > MAX_INLINE_DATA_URL_BYTES) {
        throw new ValidationError('Please upload a smaller image (under 250 KB) or configure the Supabase "avatars" storage bucket.');
      }

      throw new DatabaseError('Unable to store avatar image right now.');
    }
  };
}

module.exports = {
  DEFAULT_BUCKET,
  MAX_INLINE_DATA_URL_BYTES,
  createAvatarStorage
};
