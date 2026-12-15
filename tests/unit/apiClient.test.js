'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const apiClient = require('../../js/apiClient');

function createJsonFetchMock(status, payload) {
  const calls = [];
  const fetchFn = async (url) => {
    calls.push(url);
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => payload
    };
  };
  return { fetchFn, calls };
}

test('mapApiWorkToFrontend normalizes DB work rows, script detection, and share URLs', () => {
  const mapped = apiClient.mapApiWorkToFrontend({
    id: 'u-1',
    form_code: 'ghazal',
    title: 'Dil-e-Naadaan',
    body: 'Dil-e-naadaan tujhe hua kya hai',
    author_name: 'Mirza Ghalib',
    author_username: 'mirza_ghalib',
    script_code: 'ro',
    wah_count: 412,
    views_count: 1020,
    created_at: '2026-12-10T10:00:00Z',
    share_path: '/mirza-ghalib/ghazal/dil-e-naadaan',
    share_url: 'https://lafzon.in/mirza-ghalib/ghazal/dil-e-naadaan'
  });

  assert.equal(mapped.id, 'u-1');
  assert.equal(mapped.form, 'ghazal');
  assert.equal(mapped.author, 'Mirza Ghalib');
  assert.equal(mapped.authorUsername, 'mirza_ghalib');
  assert.equal(mapped.wah, 412);
  assert.equal(mapped.views, 1020);
  assert.equal(mapped.share_url, 'https://lafzon.in/mirza-ghalib/ghazal/dil-e-naadaan');
  assert.equal(mapped.owned, false);

  // Unknown form falls back to shayari; missing script auto-detects Devanagari/Urdu
  const hindi = apiClient.mapApiWorkToFrontend({
    id: 'u-2',
    form_code: 'unknown',
    body: 'शाम से आँख में नमी सी है'
  });
  assert.equal(hindi.form, 'shayari');
  assert.equal(hindi.scriptCode, 'hi');
  assert.equal(apiClient.mapApiWorkToFrontend(null), null);
});

test('loadLiveShowcases hydrates 3 shelves from /api/showcases and falls back cleanly on errors', async () => {
  const fallbackShowcases = [
    {
      id: 'most-liked-shayari',
      kicker: 'Readers Applause',
      title: 'Most Liked Shayari',
      subtitle: 'Static subtitle',
      formFilter: 'shayari',
      slides: [{ id: 'fb-1', form: 'shayari', body: 'Fallback sher', author: 'Gulzar', wah: 10 }]
    }
  ];

  const liveMock = createJsonFetchMock(200, {
    ok: true,
    data: {
      showcases: [
        {
          id: 'most-liked-shayari',
          title: 'Most Liked Shayari',
          formFilter: 'shayari',
          slides: [
            {
              id: 'db-1',
              form_code: 'shayari',
              title: 'Tajurba',
              body: 'Kyun darein zindagi mein kya hoga',
              author_name: 'Javed Akhtar',
              author_username: 'javed_akhtar',
              wah_count: 274,
              share_url: 'https://lafzon.in/javed-akhtar/sher/tajurba'
            }
          ]
        }
      ]
    }
  });

  const liveRes = await apiClient.loadLiveShowcases({
    canUseApi: true,
    fetchFn: liveMock.fetchFn,
    fallbackShowcases,
    limit: 5
  });
  assert.equal(liveRes.source, 'api');
  assert.equal(liveMock.calls[0], '/api/showcases?limit=5');
  assert.equal(liveRes.showcases[0].kicker, 'Readers Applause');
  assert.equal(liveRes.showcases[0].slides[0].id, 'db-1');
  assert.equal(liveRes.showcases[0].slides[0].share_url, 'https://lafzon.in/javed-akhtar/sher/tajurba');

  // 502 error falls back gracefully without throwing
  const errMock = createJsonFetchMock(502, { ok: false });
  const errRes = await apiClient.loadLiveShowcases({
    canUseApi: true,
    fetchFn: errMock.fetchFn,
    fallbackShowcases
  });
  assert.equal(errRes.source, 'local');
  assert.equal(errRes.showcases[0].slides[0].id, 'fb-1');

  // Offline mode skips fetch completely
  const offlineRes = await apiClient.loadLiveShowcases({
    canUseApi: false,
    fallbackShowcases
  });
  assert.equal(offlineRes.source, 'local');
});

test('loadLiveWorks fetches paginated works, merges local owned posts, and falls back offline', async () => {
  const ownedLocal = [
    { id: 'local-owned-1', form: 'ghazal', title: 'My Ghazal', body: 'My own lines', author: 'Me', wah: 0, owned: true }
  ];
  const fallbackPosts = [
    ...ownedLocal,
    { id: 'fb-2', form: 'nazm', title: 'Kitaabein', body: 'Kitaabein jhaankti hain', author: 'Gulzar', wah: 300, owned: false }
  ];

  const liveMock = createJsonFetchMock(200, {
    ok: true,
    data: {
      items: [
        {
          id: 'db-w1',
          form_code: 'ghazal',
          title: 'Dil-e-Naadaan',
          body: 'Dil-e-naadaan tujhe hua kya hai',
          author_name: 'Mirza Ghalib',
          author_username: 'mirza_ghalib',
          wah_count: 249,
          share_url: 'https://lafzon.in/mirza-ghalib/ghazal/dil-e-naadaan'
        }
      ],
      pagination: { total: 16, limit: 1, offset: 0 }
    }
  });

  const liveRes = await apiClient.loadLiveWorks({
    canUseApi: true,
    fetchFn: liveMock.fetchFn,
    sort: 'most_liked',
    limit: 1,
    offset: 0,
    localOwnedPosts: ownedLocal,
    fallbackPosts
  });

  assert.equal(liveRes.source, 'api');
  assert.equal(liveRes.items.length, 2);
  assert.equal(liveRes.items[0].id, 'local-owned-1');
  assert.equal(liveRes.items[1].id, 'db-w1');
  assert.equal(liveRes.pagination.hasMore, true);
  assert.equal(liveRes.pagination.total, 16);

  // Network failure cleanly falls back to filtered local posts
  const netFail = await apiClient.loadLiveWorks({
    canUseApi: true,
    fetchFn: async () => { throw new Error('offline'); },
    form: 'nazm',
    fallbackPosts
  });
  assert.equal(netFail.source, 'local');
  assert.equal(netFail.items.length, 1);
  assert.equal(netFail.items[0].id, 'fb-2');
});

test('loadLiveSearch hydrates live creations and writers from /api/search with graceful fallback', async () => {
  const liveMock = createJsonFetchMock(200, {
    ok: true,
    data: {
      query: 'ghalib',
      writers: [{ username: 'mirza_ghalib', pen_name: 'Mirza Ghalib' }],
      works: [
        {
          id: 'db-s1',
          form_code: 'ghazal',
          title: 'Dil-e-Naadaan',
          body: 'Dil-e-naadaan tujhe hua kya hai',
          author_name: 'Mirza Ghalib',
          author_username: 'mirza_ghalib',
          wah_count: 249,
          share_path: '/mirza-ghalib/ghazal/dil-e-naadaan',
          share_url: 'https://lafzon.in/mirza-ghalib/ghazal/dil-e-naadaan'
        }
      ]
    }
  });

  const res = await apiClient.loadLiveSearch({
    canUseApi: true,
    fetchFn: liveMock.fetchFn,
    q: 'ghalib',
    workLimit: 5,
    fallbackWorks: []
  });

  assert.equal(res.source, 'api');
  assert.equal(res.writers.length, 1);
  assert.equal(res.works.length, 1);
  assert.equal(res.works[0].share_path, '/mirza-ghalib/ghazal/dil-e-naadaan');

  const fallbackRes = await apiClient.loadLiveSearch({
    canUseApi: false,
    q: 'ghalib',
    fallbackWorks: [{ id: 'fb-w', form: 'ghazal', title: 'Local', body: 'Line', author: 'Mirza Ghalib' }]
  });
  assert.equal(fallbackRes.source, 'local');
  assert.equal(fallbackRes.works.length, 1);
});
