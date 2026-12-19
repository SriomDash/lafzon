'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { ValidationError } = require('../../lib/errors');
const {
  slugifySegment,
  toPoetSlug,
  toFormUrlType,
  parseUrlFormType,
  toTitleSlug,
  buildWorkSharePath,
  buildWorkShareUrl,
  parseWorkSharePath
} = require('../../lib/slug');

test('slug helpers build clean multilingual slugs for Roman, Hindi, and Urdu', () => {
  assert.equal(toPoetSlug('Mirza Ghalib'), 'mirza-ghalib');
  assert.equal(toPoetSlug('mirza_ghalib'), 'mirza-ghalib');
  assert.equal(toPoetSlug('Faiz Ahmed Faiz'), 'faiz-ahmed-faiz');
  assert.equal(toPoetSlug(''), 'poet');

  assert.equal(toTitleSlug('Dil-e-Naadaan'), 'dil-e-naadaan');
  assert.equal(toTitleSlug('हज़ारों ख़्वाहिशें ऐसी'), 'हज़ारों-ख़्वाहिशें-ऐसी');
  assert.equal(toTitleSlug('گلوں میں رنگ بھرے'), 'گلوں-میں-رنگ-بھرے');
  assert.equal(toTitleSlug('', 'Bahut nazdeek aati ja rahi ho\nSecond line'), 'bahut-nazdeek-aati-ja-rahi-ho');
  assert.equal(toTitleSlug('', ''), 'untitled');
  assert.equal(slugifySegment('a'.repeat(120), 20).length, 20);
});

test('form URL type maps shayari to sher and validates allowed types', () => {
  assert.equal(toFormUrlType('ghazal'), 'ghazal');
  assert.equal(toFormUrlType('nazm'), 'nazm');
  assert.equal(toFormUrlType('shayari'), 'sher');
  assert.equal(toFormUrlType('sher'), 'sher');

  assert.equal(parseUrlFormType('ghazal'), 'ghazal');
  assert.equal(parseUrlFormType('nazm'), 'nazm');
  assert.equal(parseUrlFormType('sher'), 'shayari');
  assert.equal(parseUrlFormType('shayari'), 'shayari');

  assert.throws(() => parseUrlFormType('sonnet'), ValidationError);
  assert.throws(() => parseUrlFormType(''), ValidationError);
});

test('buildWorkSharePath and buildWorkShareUrl generate exact canonical URLs', () => {
  assert.equal(
    buildWorkSharePath({ poet: 'mirza_ghalib', form: 'ghazal', title: 'Dil-e-Naadaan' }),
    '/mirza-ghalib/ghazal/dil-e-naadaan'
  );
  assert.equal(
    buildWorkShareUrl({ poet: 'Jaun Elia', form: 'shayari', title: 'Bichhadne Ka Iraada' }),
    'https://lafzon.in/jaun-elia/sher/bichhadne-ka-iraada'
  );
  assert.equal(
    buildWorkShareUrl({ poet: 'gulzar', form: 'nazm', title: 'किताबें झाँकती हैं' }),
    'https://lafzon.in/gulzar/nazm/किताबें-झाँकती-हैं'
  );
});

test('parseWorkSharePath parses valid 3-segment permalinks and ignores non-permalink paths', () => {
  const roman = parseWorkSharePath('/mirza-ghalib/ghazal/dil-e-naadaan');
  assert.deepEqual(roman, {
    poetSlug: 'mirza-ghalib',
    urlType: 'ghazal',
    formCode: 'ghazal',
    titleSlug: 'dil-e-naadaan'
  });

  const encodedHindi = parseWorkSharePath('/gulzar/nazm/' + encodeURIComponent('किताबें-झाँकती-हैं'));
  assert.deepEqual(encodedHindi, {
    poetSlug: 'gulzar',
    urlType: 'nazm',
    formCode: 'nazm',
    titleSlug: 'किताबें-झाँकती-हैं'
  });

  const sherAlias = parseWorkSharePath('/jaun-elia/shayari/bichhadne-ka-iraada?ref=share');
  assert.deepEqual(sherAlias, {
    poetSlug: 'jaun-elia',
    urlType: 'sher',
    formCode: 'shayari',
    titleSlug: 'bichhadne-ka-iraada'
  });

  assert.equal(parseWorkSharePath('/'), null);
  assert.equal(parseWorkSharePath('/diwan'), null);
  assert.equal(parseWorkSharePath('/api/works'), null);
  assert.equal(parseWorkSharePath('/mirza-ghalib/sonnet/dil-e-naadaan'), null);
  assert.equal(parseWorkSharePath('/a/b/c/d'), null);
});

test('vercel.json rewrites route ghazal, nazm, sher, and shayari cleanly under cleanUrls', () => {
  const fs = require('fs');
  const path = require('path');
  const config = JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', '..', 'vercel.json'), 'utf8'));

  assert.equal(config.cleanUrls, true);
  assert.ok(Array.isArray(config.rewrites));
  const bySource = new Map(config.rewrites.map((r) => [r.source, r.destination]));
  assert.equal(bySource.get('/api/(.*)'), '/api/index?__route=$1');
  for (const expected of ['/:poet/ghazal/:title', '/:poet/nazm/:title', '/:poet/sher/:title', '/:poet/shayari/:title']) {
    assert.equal(
      bySource.get(expected),
      '/diwan',
      `With cleanUrls: true, Vercel rewrite destination for ${expected} must be "/diwan" (not .html)`
    );
  }
});
