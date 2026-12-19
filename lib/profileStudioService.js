'use strict';

const {
  ValidationError,
  ConflictError,
  NotFoundError,
  UnauthorizedError
} = require('./errors');
const {
  validateUsername,
  validatePenName,
  validateBio,
  validateNewWorkPayload,
  parseAndValidateAvatarDataUrl
} = require('./profileValidators');
const { parseUuid } = require('./validators');
const { buildWorkSharePath, buildWorkShareUrl } = require('./slug');
const { signSessionJwt } = require('./jwt');
const { createProfileRepository } = require('./profileRepository');
const { createAvatarStorage } = require('./avatarStorage');

/**
 * SOLID Profile Studio Service (SRP + DIP + OCP).
 * Depends on injected abstractions (`repository`, `avatarStorage`, `signToken`)
 * so business logic is completely decoupled from Supabase internals.
 */
function attachCanonicalLinks(row) {
  const poetRef = row.author_username || row.author_name || 'poet';
  return {
    ...row,
    share_path: buildWorkSharePath({
      poet: poetRef,
      form: row.form_code,
      title: row.title,
      body: row.body || ''
    }),
    share_url: buildWorkShareUrl({
      poet: poetRef,
      form: row.form_code,
      title: row.title,
      body: row.body || ''
    })
  };
}

function createProfileStudioService(deps = {}) {
  const repository = deps.repository || createProfileRepository();
  const avatarStorage = deps.avatarStorage || createAvatarStorage();
  const signToken = deps.signToken || signSessionJwt;

  return {
    /**
     * Checks whether a username is valid and available (excluding the requesting user).
     */
    async checkUsernameAvailability(rawUsername, currentUserId = null) {
      let username;
      try {
        username = validateUsername(rawUsername);
      } catch (err) {
        return {
          username: String(rawUsername || '').trim().toLowerCase(),
          available: false,
          reason: err.message
        };
      }

      const existing = await repository.findProfileByUsername(username);
      if (!existing) {
        return { username, available: true, reason: 'Available' };
      }
      if (currentUserId && existing.id === currentUserId) {
        return { username, available: true, isCurrent: true, reason: 'This is your current username.' };
      }
      return { username, available: false, reason: 'This username is already taken.' };
    },

    /**
     * Updates pen_name, username (if unique), and/or bio, then re-issues a fresh HS256 JWT.
     */
    async updateIdentity(userId, payload = {}, authMeta = {}) {
      if (!userId) throw new UnauthorizedError('Authentication required.');

      const updates = {};
      if (payload.username !== undefined) {
        const username = validateUsername(payload.username);
        const existing = await repository.findProfileByUsername(username);
        if (existing && existing.id !== userId) {
          throw new ConflictError(`Username "@${username}" is already taken. Please choose another.`);
        }
        updates.username = username;
      }

      if (payload.pen_name !== undefined) {
        updates.pen_name = validatePenName(payload.pen_name);
      }

      if (payload.bio !== undefined) {
        updates.bio = validateBio(payload.bio);
      }

      if (Object.keys(updates).length === 0) {
        throw new ValidationError('Provide at least one field ("username", "pen_name", or "bio") to update.');
      }

      const result = await repository.updateProfileFields(userId, updates);
      if (result.conflict) {
        throw new ConflictError('That username was just claimed by someone else. Please try another.');
      }
      if (!result.data) {
        throw new NotFoundError('Writer profile not found.');
      }

      const signed = signToken({
        sub: userId,
        email: authMeta.email || '',
        username: result.data.username,
        pen_name: result.data.pen_name,
        provider: authMeta.provider || 'google'
      });

      return {
        profile: result.data,
        token: signed.token,
        expiresIn: signed.expiresIn,
        expiresAt: signed.expiresAt
      };
    },

    /**
     * Validates and uploads a new profile image, persisting its URL in `profiles.avatar_url`.
     */
    async uploadAvatar(userId, rawDataUrl) {
      if (!userId) throw new UnauthorizedError('Authentication required.');

      const validated = parseAndValidateAvatarDataUrl(rawDataUrl);
      const stored = await avatarStorage.uploadAvatar({
        userId,
        buffer: validated.buffer,
        contentType: validated.contentType,
        extension: validated.extension,
        dataUrl: validated.dataUrl
      });

      const updated = await repository.updateProfileFields(userId, { avatar_url: stored.url });
      if (!updated.data) {
        throw new NotFoundError('Writer profile not found.');
      }

      return {
        profile: updated.data,
        avatar_url: stored.url,
        storage: stored.storage
      };
    },

    /**
     * Fetches the authenticated writer's published writings with canonical share links.
     */
    async getPublishedWorks(userId, { limit = 50, offset = 0 } = {}) {
      if (!userId) throw new UnauthorizedError('Authentication required.');
      const res = await repository.findPublishedWorksByAuthor(userId, limit, offset);
      return {
        items: res.items.map(attachCanonicalLinks),
        pagination: { total: res.total, limit, offset }
      };
    },

    /**
     * Validates and persists a new published writing owned by the authenticated writer.
     */
    async publishWork(userId, payload = {}) {
      if (!userId) throw new UnauthorizedError('Authentication required.');
      const valid = validateNewWorkPayload(payload);
      const created = await repository.createPublishedWork(userId, valid);
      return {
        work: attachCanonicalLinks(created)
      };
    },

    /**
     * Deletes a published writing owned by the authenticated writer.
     */
    async deletePublishedWork(userId, rawWorkId) {
      if (!userId) throw new UnauthorizedError('Authentication required.');
      const workId = parseUuid(rawWorkId, 'id');
      const deleted = await repository.deletePublishedWork(userId, workId);
      if (!deleted) {
        throw new NotFoundError('Published writing not found.');
      }
      return { deleted: true, id: workId };
    },

    /**
     * Fetches the authenticated writer's saved writings with canonical share links.
     */
    async getSavedWorks(userId, { limit = 50, offset = 0 } = {}) {
      if (!userId) throw new UnauthorizedError('Authentication required.');
      const res = await repository.findSavedWorksByUser(userId, limit, offset);
      return {
        items: res.items.map(attachCanonicalLinks),
        source: res.source,
        pagination: { total: res.total, limit, offset }
      };
    },

    async saveWork(userId, workId) {
      if (!userId) throw new UnauthorizedError('Authentication required.');
      return repository.saveWorkForUser(userId, workId);
    },

    async removeSavedWork(userId, workId) {
      if (!userId) throw new UnauthorizedError('Authentication required.');
      return repository.unsaveWorkForUser(userId, workId);
    }
  };
}

module.exports = {
  createProfileStudioService,
  attachCanonicalLinks
};
