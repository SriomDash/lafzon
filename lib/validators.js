'use strict';

const { ValidationError } = require('./errors');

/**
 * Input validation & sanitization helpers shared across all GET endpoints.
 */
const ALLOWED_FORMS = new Set(['ghazal', 'shayari', 'nazm']);
const ALLOWED_SORTS = new Set(['latest', 'most_liked', 'most_viewed']);
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parsePositiveInt(raw, fallback, min, max, fieldName) {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const num = Number.parseInt(String(raw), 10);
  if (!Number.isFinite(num) || num < min || num > max) {
    throw new ValidationError(`Invalid "${fieldName}" parameter. Must be an integer between ${min} and ${max}.`);
  }
  return num;
}

function parseFormCode(raw) {
  if (raw === undefined || raw === null || raw === '' || raw === 'all') return null;
  const normalized = String(raw).trim().toLowerCase();
  if (!ALLOWED_FORMS.has(normalized)) {
    throw new ValidationError('Invalid "form" parameter. Allowed values: ghazal, shayari, nazm.');
  }
  return normalized;
}

function parseSort(raw) {
  if (raw === undefined || raw === null || raw === '') return 'latest';
  const normalized = String(raw).trim().toLowerCase();
  if (!ALLOWED_SORTS.has(normalized)) {
    throw new ValidationError('Invalid "sort" parameter. Allowed values: latest, most_liked, most_viewed.');
  }
  return normalized;
}

function parseUuid(raw, fieldName = 'id') {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!UUID_REGEX.test(value)) {
    throw new ValidationError(`Invalid "${fieldName}" parameter. Expected a valid UUID.`);
  }
  return value;
}

function parseSearchTerm(raw, maxLen = 100) {
  if (raw === undefined || raw === null) return '';
  const cleaned = String(raw).trim();
  if (cleaned.length > maxLen) {
    throw new ValidationError(`Search query cannot exceed ${maxLen} characters.`);
  }
  return cleaned;
}

/**
 * Escapes PostgREST filter syntax characters so ilike patterns stay safe.
 */
function sanitizeLikePattern(term) {
  return term.replace(/[%_,()]/g, (ch) => `\\${ch}`);
}

module.exports = {
  ALLOWED_FORMS,
  parsePositiveInt,
  parseFormCode,
  parseSort,
  parseUuid,
  parseSearchTerm,
  sanitizeLikePattern
};
