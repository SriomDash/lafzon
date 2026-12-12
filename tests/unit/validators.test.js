'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { ValidationError } = require('../../lib/errors');
const {
  parsePositiveInt,
  parseFormCode,
  parseSort,
  parseUuid,
  parseSearchTerm,
  sanitizeLikePattern
} = require('../../lib/validators');

test('parsePositiveInt handles fallbacks, bounds, and invalid values', () => {
  assert.equal(parsePositiveInt(undefined, 20, 1, 50, 'limit'), 20);
  assert.equal(parsePositiveInt('', 10, 0, 50, 'offset'), 10);
  assert.equal(parsePositiveInt('15', 20, 1, 50, 'limit'), 15);
  assert.throws(() => parsePositiveInt('0', 20, 1, 50, 'limit'), ValidationError);
  assert.throws(() => parsePositiveInt('999', 20, 1, 50, 'limit'), ValidationError);
  assert.throws(() => parsePositiveInt('abc', 20, 1, 50, 'limit'), ValidationError);
});

test('parseFormCode allows only ghazal, shayari, nazm, or all/empty', () => {
  assert.equal(parseFormCode(undefined), null);
  assert.equal(parseFormCode('all'), null);
  assert.equal(parseFormCode('  Ghazal '), 'ghazal');
  assert.equal(parseFormCode('SHAYARI'), 'shayari');
  assert.equal(parseFormCode('nazm'), 'nazm');
  assert.throws(() => parseFormCode('haiku'), ValidationError);
});

test('parseSort validates allowed sorting modes', () => {
  assert.equal(parseSort(undefined), 'latest');
  assert.equal(parseSort('most_liked'), 'most_liked');
  assert.equal(parseSort('most_viewed'), 'most_viewed');
  assert.throws(() => parseSort('random'), ValidationError);
});

test('parseUuid validates RFC4122 UUID format', () => {
  const valid = '57ec441d-dbb7-4ddb-ad0f-9a049b48ddde';
  assert.equal(parseUuid(valid), valid);
  assert.throws(() => parseUuid('not-a-uuid'), ValidationError);
  assert.throws(() => parseUuid(''), ValidationError);
});

test('parseSearchTerm trims and enforces max length', () => {
  assert.equal(parseSearchTerm('  Ghalib  ', 50), 'Ghalib');
  assert.equal(parseSearchTerm(null, 50), '');
  assert.throws(() => parseSearchTerm('a'.repeat(101), 100), ValidationError);
});

test('sanitizeLikePattern escapes PostgREST filter control characters', () => {
  const raw = 'ghalib%_test,(x)';
  assert.equal(sanitizeLikePattern(raw), 'ghalib\\%\\_test\\,\\(x\\)');
});
