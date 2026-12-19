'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { ValidationError } = require('../../lib/errors');
const {
  validateUsername,
  validatePenName,
  validateBio,
  detectScriptCode,
  validateNewWorkPayload,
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

test('detectScriptCode and validateNewWorkPayload normalize forms, scripts, and lengths', () => {
  assert.equal(detectScriptCode('कुछ तो है जिसकी पर्दादारी है'), 'hi');
  assert.equal(detectScriptCode('دلِ ناداں تجھے ہوا کیا ہے'), 'ur');
  assert.equal(detectScriptCode('Dil-e-naadaan tujhe hua kya hai'), 'ro');

  const work = validateNewWorkPayload({
    form: 'sher',
    title: '  Raat ki Baat  ',
    body: 'Chand khamosh tha\r\nMain jaagta raha  '
  });
  assert.deepEqual(work, {
    form_code: 'shayari',
    script_code: 'ro',
    title: 'Raat ki Baat',
    body: 'Chand khamosh tha\nMain jaagta raha'
  });

  const hiWork = validateNewWorkPayload({
    form_code: 'nazm',
    body: 'ख़ामोश रात की बात'
  });
  assert.equal(hiWork.script_code, 'hi');
  assert.equal(hiWork.title, null);

  assert.throws(() => validateNewWorkPayload({ form_code: 'novel', body: 'hi' }), ValidationError);
  assert.throws(() => validateNewWorkPayload({ form_code: 'ghazal', body: '   ' }), ValidationError);
  assert.throws(() => validateNewWorkPayload({ form_code: 'ghazal', title: 't'.repeat(161), body: 'line' }), ValidationError);
  assert.throws(() => validateNewWorkPayload({ form_code: 'ghazal', body: 'b'.repeat(12001) }), ValidationError);
});
