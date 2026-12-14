'use strict';

const { ValidationError } = require('./errors');

/**
 * Canonical Permalink & Unicode Slug Utilities for lafzon.
 * Format: https://lafzon.in/<poet_name>/<ghazal|nazm|sher>/<title>
 */
const CANONICAL_ORIGIN = 'https://lafzon.in';

const FORM_TO_URL_TYPE = Object.freeze({
  ghazal: 'ghazal',
  nazm: 'nazm',
  shayari: 'sher',
  sher: 'sher'
});

const URL_TYPE_TO_FORM = Object.freeze({
  ghazal: 'ghazal',
  nazm: 'nazm',
  sher: 'shayari',
  shayari: 'shayari'
});

/**
 * Normalizes any multilingual string (Roman, Devanagari, Urdu Nastaliq) into a clean
 * lowercase hyphen-separated URL segment while preserving Unicode letters, marks & digits.
 */
function slugifySegment(raw, maxLength = 96) {
  if (raw === undefined || raw === null) return '';
  const normalized = String(raw)
    .normalize('NFC')
    .trim()
    .toLowerCase()
    // Treat underscores, apostrophes, and punctuation as separators
    .replace(/['’`]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (normalized.length <= maxLength) return normalized;
  return normalized.slice(0, maxLength).replace(/-+$/g, '');
}

/**
 * Converts a poet's pen name or username (e.g. "Mirza Ghalib" / "mirza_ghalib")
 * into a clean hyphenated URL slug ("mirza-ghalib").
 */
function toPoetSlug(poetNameOrUsername) {
  return slugifySegment(poetNameOrUsername, 64) || 'poet';
}

/**
 * Maps internal form_code ("ghazal" | "nazm" | "shayari") to canonical URL type
 * ("ghazal" | "nazm" | "sher").
 */
function toFormUrlType(formCode) {
  const key = String(formCode || '').trim().toLowerCase();
  return FORM_TO_URL_TYPE[key] || 'sher';
}

/**
 * Validates and maps a URL type segment ("ghazal" | "nazm" | "sher" | "shayari")
 * back to internal database form_code ("ghazal" | "nazm" | "shayari").
 */
function parseUrlFormType(rawType) {
  const key = String(rawType || '').trim().toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(URL_TYPE_TO_FORM, key)) {
    throw new ValidationError('Invalid "type" parameter. Allowed values: ghazal, nazm, sher.');
  }
  return URL_TYPE_TO_FORM[key];
}

/**
 * Builds the title slug from the content title, falling back to the opening words
 * of the verse body when a piece is untitled.
 */
function toTitleSlug(title, fallbackBody = '') {
  const fromTitle = slugifySegment(title, 96);
  if (fromTitle) return fromTitle;

  const firstLine = String(fallbackBody || '').split(/\r?\n/)[0] || '';
  const openingWords = firstLine.trim().split(/\s+/).slice(0, 6).join(' ');
  return slugifySegment(openingWords, 96) || 'untitled';
}

/**
 * Builds the canonical relative permalink path: /<poet_name>/<ghazal|nazm|sher>/<title>
 */
function buildWorkSharePath({ poet, form, title, body = '' } = {}) {
  const poetSlug = toPoetSlug(poet);
  const typeSlug = toFormUrlType(form);
  const titleSlug = toTitleSlug(title, body);
  return `/${poetSlug}/${typeSlug}/${titleSlug}`;
}

/**
 * Builds the full canonical shareable URL:
 * https://lafzon.in/<poet_name>/<ghazal|nazm|sher>/<title>
 */
function buildWorkShareUrl({ poet, form, title, body = '', origin = CANONICAL_ORIGIN } = {}) {
  const base = String(origin || CANONICAL_ORIGIN).replace(/\/+$/g, '');
  return `${base}${buildWorkSharePath({ poet, form, title, body })}`;
}

function safeDecodeSegment(segment) {
  try {
    return decodeURIComponent(segment);
  } catch (_err) {
    return segment;
  }
}

/**
 * Parses a 3-segment permalink path "/<poet>/<ghazal|nazm|sher|shayari>/<title>"
 * into normalized lookup parts, or returns null if the path is not a work permalink.
 */
function parseWorkSharePath(pathname) {
  const cleaned = String(pathname || '').split('?')[0].split('#')[0].replace(/^\/+|\/+$/g, '');
  if (!cleaned) return null;

  const parts = cleaned.split('/');
  if (parts.length !== 3) return null;

  const rawPoet = safeDecodeSegment(parts[0]);
  const rawType = safeDecodeSegment(parts[1]).trim().toLowerCase();
  const rawTitle = safeDecodeSegment(parts[2]);

  if (!Object.prototype.hasOwnProperty.call(URL_TYPE_TO_FORM, rawType)) {
    return null;
  }

  const poetSlug = slugifySegment(rawPoet, 64);
  const titleSlug = slugifySegment(rawTitle, 96);
  if (!poetSlug || !titleSlug) return null;

  return {
    poetSlug,
    urlType: FORM_TO_URL_TYPE[rawType],
    formCode: URL_TYPE_TO_FORM[rawType],
    titleSlug
  };
}

module.exports = {
  CANONICAL_ORIGIN,
  FORM_TO_URL_TYPE,
  URL_TYPE_TO_FORM,
  slugifySegment,
  toPoetSlug,
  toFormUrlType,
  parseUrlFormType,
  toTitleSlug,
  buildWorkSharePath,
  buildWorkShareUrl,
  parseWorkSharePath
};
