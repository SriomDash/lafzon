'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { ValidationError } = require('../../lib/errors');
const {
  validateUsername,
  validatePenName,
  validateBio,
  countNonEmptyLines,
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

test('detectScriptCode, countNonEmptyLines, and validateNewWorkPayload enforce per-form limits and mandatory titles', () => {
  assert.equal(detectScriptCode('कुछ तो है जिसकी पर्दादारी है'), 'hi');
  assert.equal(detectScriptCode('دلِ ناداں تجھے ہوا کیا ہے'), 'ur');
  assert.equal(detectScriptCode('Dil-e-naadaan tujhe hua kya hai'), 'ro');
  assert.equal(countNonEmptyLines('Line 1\n\nLine 2\r\n   \nLine 3\nLine 4'), 4);

  // Shayari: title optional, min 1 line, max 600 chars
  const shayari = validateNewWorkPayload({
    form: 'sher',
    body: 'Chand khamosh tha\r\nMain jaagta raha  '
  });
  assert.deepEqual(shayari, {
    form_code: 'shayari',
    script_code: 'ro',
    title: null,
    body: 'Chand khamosh tha\nMain jaagta raha'
  });
  assert.throws(() => validateNewWorkPayload({ form_code: 'shayari', body: 's'.repeat(601) }), ValidationError);

  // Ghazal: title mandatory (>= 2 chars), min 4 non-empty lines, max 2500 chars
  const ghazalBody = 'Line one\nLine two\n\nLine three\nLine four';
  const ghazal = validateNewWorkPayload({
    form_code: 'ghazal',
    title: '  Dil-e-Naadaan  ',
    body: ghazalBody
  });
  assert.equal(ghazal.title, 'Dil-e-Naadaan');
  assert.equal(ghazal.form_code, 'ghazal');
  assert.throws(() => validateNewWorkPayload({ form_code: 'ghazal', body: ghazalBody }), ValidationError);
  assert.throws(() => validateNewWorkPayload({ form_code: 'ghazal', title: 'A', body: ghazalBody }), ValidationError);
  assert.throws(() => validateNewWorkPayload({ form_code: 'ghazal', title: 'Valid Title', body: 'Line 1\nLine 2' }), ValidationError);
  assert.throws(() => validateNewWorkPayload({ form_code: 'ghazal', title: 'Valid Title', body: 'a\nb\nc\n' + 'd'.repeat(2500) }), ValidationError);

  // Nazm: title mandatory (>= 2 chars), min 4 non-empty lines, max 4000 chars
  const hiNazm = validateNewWorkPayload({
    form_code: 'nazm',
    title: 'ख़ामोश रात',
    body: 'पंक्ति एक\nपंक्ति दो\nपंक्ति तीन\nपंक्ति चार'
  });
  assert.equal(hiNazm.script_code, 'hi');
  assert.equal(hiNazm.title, 'ख़ामोश रात');
  assert.throws(() => validateNewWorkPayload({ form_code: 'nazm', body: 'पंक्ति एक\nपंक्ति दो\nपंक्ति तीन\nपंक्ति चार' }), ValidationError);
  assert.throws(() => validateNewWorkPayload({ form_code: 'nazm', title: 'Valid Nazm', body: 'One\nTwo\nThree' }), ValidationError);
  assert.throws(() => validateNewWorkPayload({ form_code: 'nazm', title: 'Valid Nazm', body: 'a\nb\nc\n' + 'd'.repeat(4000) }), ValidationError);

  assert.throws(() => validateNewWorkPayload({ form_code: 'novel', title: 'T', body: 'hi' }), ValidationError);
  assert.throws(() => validateNewWorkPayload({ form_code: 'shayari', body: '   ' }), ValidationError);
  assert.throws(() => validateNewWorkPayload({ form_code: 'ghazal', title: 't'.repeat(121), body: ghazalBody }), ValidationError);
});
