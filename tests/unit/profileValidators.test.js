'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { ValidationError } = require('../../lib/errors');
const {
  validateUsername,
  validatePenName,
  validateBio,
  matchesImageMagicBytes,
  parseAndValidateAvatarDataUrl
} = require('../../lib/profileValidators');

test('validateUsername enforces length, allowed characters, normalization, and reserved words', () => {
  assert.equal(validateUsername('  Mirza_Ghalib  '), 'mirza_ghalib');
  assert.equal(validateUsername('poet_99'), 'poet_99');

  assert.throws(() => validateUsername(''), ValidationError);
  assert.throws(() => validateUsername('ab'), ValidationError);
  assert.throws(() => validateUsername('a'.repeat(32)), ValidationError);
  assert.throws(() => validateUsername('bad-name!'), ValidationError);
  assert.throws(() => validateUsername('_leading'), ValidationError);
  assert.throws(() => validateUsername('admin'), ValidationError);
  assert.throws(() => validateUsername('ghazal'), ValidationError);
  assert.throws(() => validateUsername('api'), ValidationError);
});

test('validatePenName and validateBio enforce clean length limits', () => {
  assert.equal(validatePenName('  Jaun Elia  '), 'Jaun Elia');
  assert.throws(() => validatePenName('A'), ValidationError);
  assert.throws(() => validatePenName('x'.repeat(50)), ValidationError);

  assert.equal(validateBio('  Quiet verse maker.  '), 'Quiet verse maker.');
  assert.equal(validateBio(null), '');
  assert.throws(() => validateBio('z'.repeat(281)), ValidationError);
});

test('parseAndValidateAvatarDataUrl verifies MIME, base64 structure, and real magic bytes', () => {
  // Real minimal PNG header (8-byte signature + padding)
  const pngBuf = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.from([0x00, 0x00, 0x00, 0x0d])
  ]);
  const pngUrl = `data:image/png;base64,${pngBuf.toString('base64')}`;
  const parsedPng = parseAndValidateAvatarDataUrl(pngUrl);
  assert.equal(parsedPng.contentType, 'image/png');
  assert.equal(parsedPng.extension, 'png');
  assert.equal(parsedPng.sizeBytes, pngBuf.length);

  // Real JPEG header
  const jpgBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
  assert.equal(matchesImageMagicBytes(jpgBuf, 'image/jpeg'), true);

  // Real WebP header
  const webpBuf = Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'latin1');
  assert.equal(matchesImageMagicBytes(webpBuf, 'image/webp'), true);

  // Disguised payload claiming PNG but containing HTML/text
  const fakePng = `data:image/png;base64,${Buffer.from('<script>alert(1)</script>').toString('base64')}`;
  assert.throws(() => parseAndValidateAvatarDataUrl(fakePng), ValidationError);

  // Unsupported MIME
  assert.throws(() => parseAndValidateAvatarDataUrl('data:image/svg+xml;base64,PHN2Zz4='), ValidationError);
  assert.throws(() => parseAndValidateAvatarDataUrl(''), ValidationError);
});
