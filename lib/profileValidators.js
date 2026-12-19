'use strict';

const { ValidationError } = require('./errors');

/**
 * SRP: Pure domain validation & sanitization rules for writer profile operations.
 * Contains zero HTTP or database dependencies.
 */
const USERNAME_REGEX = /^[a-z0-9](?:[a-z0-9_]{1,28}[a-z0-9])?$/;
const RESERVED_USERNAMES = new Set([
  'admin',
  'api',
  'auth',
  'diwan',
  'ghazal',
  'help',
  'home',
  'lafzon',
  'login',
  'logout',
  'nazm',
  'privacy',
  'profile',
  'root',
  'search',
  'settings',
  'shayari',
  'sher',
  'sitemap',
  'support',
  'system',
  'terms',
  'works',
  'writers'
]);

const ALLOWED_AVATAR_MIMES = Object.freeze({
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif'
});

const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB hard cap

function normalizeUsername(raw) {
  return String(raw || '').trim().toLowerCase();
}

/**
 * Validates username syntax and reserved-route protection.
 * Throws ValidationError on invalid input; returns normalized username otherwise.
 */
function validateUsername(raw) {
  const username = normalizeUsername(raw);
  if (!username) {
    throw new ValidationError('Username is required.');
  }
  if (username.length < 3 || username.length > 30) {
    throw new ValidationError('Username must be between 3 and 30 characters.');
  }
  if (!USERNAME_REGEX.test(username)) {
    throw new ValidationError('Username may contain only lowercase letters, numbers, and underscores.');
  }
  if (RESERVED_USERNAMES.has(username)) {
    throw new ValidationError('This username is reserved. Please choose another.');
  }
  return username;
}

function validatePenName(raw) {
  const penName = String(raw || '').trim();
  if (penName.length < 2 || penName.length > 48) {
    throw new ValidationError('Pen name must be between 2 and 48 characters.');
  }
  return penName;
}

function validateBio(raw) {
  const bio = String(raw === undefined || raw === null ? '' : raw).trim();
  if (bio.length > 280) {
    throw new ValidationError('Bio cannot exceed 280 characters.');
  }
  return bio;
}

/**
 * Verifies real image magic bytes match declared MIME type to prevent disguised uploads.
 */
function matchesImageMagicBytes(buffer, mime) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return false;
  if (mime === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mime === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mime === 'image/gif') {
    return buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46;
  }
  if (mime === 'image/webp') {
    return (
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP'
    );
  }
  return false;
}

/**
 * Parses and validates a base64 image data URL (e.g. "data:image/webp;base64,...").
 */
function parseAndValidateAvatarDataUrl(rawDataUrl) {
  if (typeof rawDataUrl !== 'string' || !rawDataUrl.trim()) {
    throw new ValidationError('Avatar image data is required.');
  }
  const match = rawDataUrl.trim().match(/^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    throw new ValidationError('Unsupported image format. Please upload a JPEG, PNG, WebP, or GIF image.');
  }
  const contentType = match[1].toLowerCase();
  const base64Body = match[2];
  const extension = ALLOWED_AVATAR_MIMES[contentType];
  const buffer = Buffer.from(base64Body, 'base64');

  if (buffer.length === 0) {
    throw new ValidationError('Uploaded image appears to be empty.');
  }
  if (buffer.length > MAX_AVATAR_BYTES) {
    throw new ValidationError('Avatar image must be 2 MB or smaller.');
  }
  if (!matchesImageMagicBytes(buffer, contentType)) {
    throw new ValidationError('Image content does not match the declared file type.');
  }

  return {
    buffer,
    contentType,
    extension,
    dataUrl: `data:${contentType};base64,${base64Body}`,
    sizeBytes: buffer.length
  };
}

module.exports = {
  RESERVED_USERNAMES,
  ALLOWED_AVATAR_MIMES,
  MAX_AVATAR_BYTES,
  normalizeUsername,
  validateUsername,
  validatePenName,
  validateBio,
  matchesImageMagicBytes,
  parseAndValidateAvatarDataUrl
};
