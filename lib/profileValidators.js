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
const ALLOWED_WORK_FORMS = new Set(['ghazal', 'nazm', 'shayari']);
const ALLOWED_SCRIPT_CODES = new Set(['hi', 'ur', 'ro']);
const WORK_FORM_RULES = Object.freeze({
  ghazal: Object.freeze({
    label: 'Ghazal',
    titleRequired: true,
    minTitleLen: 2,
    maxTitleLen: 120,
    minLines: 4,
    maxBodyLen: 2500
  }),
  nazm: Object.freeze({
    label: 'Nazm',
    titleRequired: true,
    minTitleLen: 2,
    maxTitleLen: 120,
    minLines: 4,
    maxBodyLen: 4000
  }),
  shayari: Object.freeze({
    label: 'Shayari',
    titleRequired: false,
    minTitleLen: 0,
    maxTitleLen: 120,
    minLines: 1,
    maxBodyLen: 600
  })
});

function countNonEmptyLines(text) {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .length;
}

function detectScriptCode(text) {
  const sample = String(text || '');
  const ur = (sample.match(/[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length;
  const hi = (sample.match(/[\u0900-\u097F]/g) || []).length;
  if (ur > hi && ur > 0) return 'ur';
  if (hi > 0) return 'hi';
  return 'ro';
}

function validateNewWorkPayload(payload = {}) {
  const input = payload && typeof payload === 'object' ? payload : {};
  let rawForm = String(input.form_code || input.form || '').trim().toLowerCase();
  if (rawForm === 'sher') rawForm = 'shayari';
  if (!ALLOWED_WORK_FORMS.has(rawForm)) {
    throw new ValidationError('Invalid literary form. Allowed values: ghazal, nazm, shayari.');
  }

  const rules = WORK_FORM_RULES[rawForm];
  const rawTitle = input.title === undefined || input.title === null ? '' : String(input.title).trim();
  if (rules.titleRequired && rawTitle.length < rules.minTitleLen) {
    throw new ValidationError(`A title is required for a ${rules.label} (at least ${rules.minTitleLen} characters).`);
  }
  if (rawTitle.length > rules.maxTitleLen) {
    throw new ValidationError(`Title cannot exceed ${rules.maxTitleLen} characters.`);
  }
  const title = rawTitle || null;

  const body = String(input.body || '').replace(/\r\n/g, '\n').trim();
  if (!body) {
    throw new ValidationError('Verse body is required before publishing.');
  }
  const lineCount = countNonEmptyLines(body);
  if (lineCount < rules.minLines) {
    if (rawForm === 'ghazal') {
      throw new ValidationError('A Ghazal requires at least 4 lines (2 couplets).');
    }
    throw new ValidationError(`A ${rules.label} requires at least ${rules.minLines} lines.`);
  }
  if (body.length > rules.maxBodyLen) {
    throw new ValidationError(`${rules.label} cannot exceed ${rules.maxBodyLen} characters.`);
  }

  const requestedScript = String(input.script_code || input.script || '').trim().toLowerCase();
  const scriptCode = ALLOWED_SCRIPT_CODES.has(requestedScript)
    ? requestedScript
    : detectScriptCode(`${rawTitle} ${body}`);

  return {
    form_code: rawForm,
    script_code: scriptCode,
    title,
    body
  };
}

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
  ALLOWED_WORK_FORMS,
  ALLOWED_SCRIPT_CODES,
  WORK_FORM_RULES,
  normalizeUsername,
  validateUsername,
  validatePenName,
  validateBio,
  countNonEmptyLines,
  detectScriptCode,
  validateNewWorkPayload,
  matchesImageMagicBytes,
  parseAndValidateAvatarDataUrl
};
