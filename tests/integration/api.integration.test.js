'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { getEnvConfig } = require('../../lib/env');
const { signSessionJwt, SESSION_COOKIE_NAME } = require('../../lib/jwt');
const { invokeHandler } = require('../helpers/httpMock');
const apiClient = require('../../js/apiClient');

const apiRouter = require('../../api/index');
const healthRoute = require('../../lib/routes/health');
const showcasesRoute = require('../../lib/routes/showcases');
const worksRoute = require('../../lib/routes/works');
const workRoute = require('../../lib/routes/work');
const searchRoute = require('../../lib/routes/search');
const writersRoute = require('../../lib/routes/writers');
const poetsRoute = require('../../lib/routes/poets');
const authConfigRoute = require('../../lib/routes/auth/config');
const authMeRoute = require('../../lib/routes/auth/me');
const authProfileRoute = require('../../lib/routes/auth/profile');
const authLogoutRoute = require('../../lib/routes/auth/logout');
const profileCheckRoute = require('../../lib/routes/profile/check-username');
const profileIdentityRoute = require('../../lib/routes/profile/identity');
const profileWorksRoute = require('../../lib/routes/profile/works');
const profileSavedRoute = require('../../lib/routes/profile/saved');

const MAX_LATENCY_MS = Number.parseInt(process.env.LAFZON_MAX_LATENCY_MS || '15000', 10);
const COLD_START_LATENCY_MS = Math.max(MAX_LATENCY_MS, 25000);
const latencyReport = [];
let firstWorkId = null;

function assertCommonContract(res, label, maxLatencyMs = MAX_LATENCY_MS) {
  assert.equal(res.headers['content-type'], 'application/json; charset=utf-8', `${label}: content-type`);
  assert.equal(res.headers['cache-control'], 'no-store, no-cache, must-revalidate', `${label}: no-store`);
  assert.equal(res.headers['x-content-type-options'], 'nosniff', `${label}: nosniff`);
  assert.ok(res.headers['x-ratelimit-limit'], `${label}: X-RateLimit-Limit missing`);
  assert.ok(res.durationMs < maxLatencyMs, `${label}: latency ${res.durationMs}ms exceeded ${maxLatencyMs}ms`);

  // Verify secret key never leaks in any serialized response
  const { secretKey } = getEnvConfig();
  assert.equal(JSON.stringify(res.body).includes(secretKey), false, `${label}: secret key leaked`);

  latencyReport.push({ endpoint: label, status: res.status, latencyMs: res.durationMs });
}

test('GET /api/health verifies live Supabase connectivity and latency', async () => {
  const res = await invokeHandler(healthRoute, { url: '/api/health', ip: '203.0.113.101' });
  assert.equal(res.status, 200);
  assertCommonContract(res, 'GET /api/health', COLD_START_LATENCY_MS);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.data.connected, true);
  assert.equal(res.body.data.literaryFormsLoaded, 3);
});

test('GET /api/showcases returns 3 curated shelves with 5 slides each', async () => {
  const res = await invokeHandler(showcasesRoute, { url: '/api/showcases?limit=5', ip: '203.0.113.102' });
  assert.equal(res.status, 200);
  assertCommonContract(res, 'GET /api/showcases?limit=5');

  const shelves = res.body.data.showcases;
  assert.equal(shelves.length, 3);
  for (const shelf of shelves) {
    assert.equal(shelf.slides.length, 5, `Shelf ${shelf.id} should return 5 slides`);
    for (const slide of shelf.slides) {
      assert.ok(slide.id && slide.body && slide.author_name);
      assert.ok(typeof slide.wah_count === 'number');
    }
  }

  // Verify descending wah_count on Most Liked Shayari & Most Liked Ghazal
  for (const shelfId of ['most-liked-shayari', 'most-liked-ghazal']) {
    const shelf = shelves.find((s) => s.id === shelfId);
    for (let i = 1; i < shelf.slides.length; i++) {
      assert.ok(shelf.slides[i - 1].wah_count >= shelf.slides[i].wah_count);
    }
  }
});

test('GET /api/works supports form, writer, q, sort, and pagination', async () => {
  const rAll = await invokeHandler(worksRoute, { url: '/api/works?sort=most_liked&limit=16', ip: '203.0.113.103' });
  assert.equal(rAll.status, 200);
  assertCommonContract(rAll, 'GET /api/works?sort=most_liked');
  assert.ok(rAll.body.data.pagination.total >= 10);
  firstWorkId = rAll.body.data.items[0].id;

  const rGhazal = await invokeHandler(worksRoute, { url: '/api/works?form=ghazal&sort=most_viewed', ip: '203.0.113.103' });
  assert.equal(rGhazal.status, 200);
  assertCommonContract(rGhazal, 'GET /api/works?form=ghazal');
  assert.ok(rGhazal.body.data.items.length > 0);
  assert.ok(rGhazal.body.data.items.every((w) => w.form_code === 'ghazal'));

  const rWriter = await invokeHandler(worksRoute, { url: '/api/works?writer=mirza_ghalib&sort=latest', ip: '203.0.113.103' });
  assert.equal(rWriter.status, 200);
  assertCommonContract(rWriter, 'GET /api/works?writer=mirza_ghalib');
  assert.ok(rWriter.body.data.items.length >= 2);
  assert.ok(rWriter.body.data.items.every((w) => w.author_username === 'mirza_ghalib'));

  const rQuery = await invokeHandler(worksRoute, { url: '/api/works?q=gulzar', ip: '203.0.113.103' });
  assert.equal(rQuery.status, 200);
  assertCommonContract(rQuery, 'GET /api/works?q=gulzar');
  assert.ok(rQuery.body.data.items.length >= 2);
});

test('GET /api/work returns single work with 7-day analytics and 404 on unknown UUID', async () => {
  if (!firstWorkId) {
    const seedRes = await invokeHandler(worksRoute, { url: '/api/works?limit=1', ip: '203.0.113.109' });
    firstWorkId = seedRes.body && seedRes.body.data && seedRes.body.data.items[0] && seedRes.body.data.items[0].id;
  }
  assert.ok(firstWorkId, 'Expected a valid work UUID from /api/works');

  const rFound = await invokeHandler(workRoute, { url: `/api/work?id=${firstWorkId}`, ip: '203.0.113.104' });
  assert.equal(rFound.status, 200);
  assertCommonContract(rFound, 'GET /api/work?id=<uuid>');
  assert.equal(rFound.body.data.work.id, firstWorkId);
  assert.ok(Array.isArray(rFound.body.data.dailyAnalytics));
  assert.ok(rFound.body.data.dailyAnalytics.length >= 1);

  const rMissing = await invokeHandler(workRoute, {
    url: '/api/work?id=00000000-0000-4000-8000-000000000000',
    ip: '203.0.113.104'
  });
  assert.equal(rMissing.status, 404);
  assertCommonContract(rMissing, 'GET /api/work (404)');
  assert.equal(rMissing.body.error.code, 'NOT_FOUND');
});

test('GET /api/search returns grouped writers and works for classic poets', async () => {
  const rGhalib = await invokeHandler(searchRoute, { url: '/api/search?q=ghalib', ip: '203.0.113.105' });
  assert.equal(rGhalib.status, 200);
  assertCommonContract(rGhalib, 'GET /api/search?q=ghalib');
  assert.ok(rGhalib.body.data.writers.some((w) => w.username === 'mirza_ghalib'));
  assert.ok(rGhalib.body.data.works.length >= 2);

  const rEmpty = await invokeHandler(searchRoute, { url: '/api/search', ip: '203.0.113.105' });
  assert.equal(rEmpty.status, 200);
  assertCommonContract(rEmpty, 'GET /api/search (default)');
  assert.ok(rEmpty.body.data.works.length > 0);
});

test('GET /api/writers returns directory, search, single profile, and 404 for unknown writer', async () => {
  const rDir = await invokeHandler(writersRoute, { url: '/api/writers?q=faiz&limit=10', ip: '203.0.113.106' });
  assert.equal(rDir.status, 200);
  assertCommonContract(rDir, 'GET /api/writers?q=faiz');
  assert.ok(rDir.body.data.items.some((w) => w.username === 'faiz_ahmed_faiz'));

  const rOne = await invokeHandler(writersRoute, { url: '/api/writers?username=jaun_elia', ip: '203.0.113.106' });
  assert.equal(rOne.status, 200);
  assertCommonContract(rOne, 'GET /api/writers?username=jaun_elia');
  assert.equal(rOne.body.data.writer.pen_name, 'Jaun Elia');
  assert.ok(rOne.body.data.works.length >= 2);

  const rNone = await invokeHandler(writersRoute, { url: '/api/writers?username=nonexistent_poet_xyz', ip: '203.0.113.106' });
  assert.equal(rNone.status, 404);
  assertCommonContract(rNone, 'GET /api/writers (404)');
  assert.equal(rNone.body.error.code, 'NOT_FOUND');
});

test('GET /api/poets returns poet name, image, bio & writing titles (no body) and links cleanly to /api/work detail', async () => {
  // 1. Search poet by name
  const rSearch = await invokeHandler(poetsRoute, { url: '/api/poets?q=ghalib', ip: '203.0.113.107' });
  assert.equal(rSearch.status, 200);
  assertCommonContract(rSearch, 'GET /api/poets?q=ghalib');
  assert.equal(rSearch.body.data.poets.length, 1);

  const ghalib = rSearch.body.data.poets[0];
  assert.equal(ghalib.pen_name, 'Mirza Ghalib');
  assert.equal(ghalib.username, 'mirza_ghalib');
  assert.ok('avatar_url' in ghalib);
  assert.ok(typeof ghalib.bio === 'string' && ghalib.bio.length > 10);
  assert.ok(ghalib.writings.length >= 2);
  assert.equal(ghalib.writings_count, ghalib.writings.length);

  // Strictly ensure NO writing body is included in poet search results
  for (const writing of ghalib.writings) {
    assert.ok(writing.id && writing.title && writing.form_code);
    assert.equal('body' in writing, false, 'Poet search writings list must NOT expose poem body');
  }

  // 2. Click any writing from the poet's list -> fetch full writing in detail via GET /api/work
  const chosenId = ghalib.writings[0].id;
  const rDetail = await invokeHandler(workRoute, { url: `/api/work?id=${chosenId}`, ip: '203.0.113.107' });
  assert.equal(rDetail.status, 200);
  assertCommonContract(rDetail, 'GET /api/work (from poet list)');
  assert.equal(rDetail.body.data.work.id, chosenId);
  assert.equal(rDetail.body.data.work.author_name, 'Mirza Ghalib');
  assert.ok(typeof rDetail.body.data.work.body === 'string' && rDetail.body.data.work.body.length > 10);

  // 3. Single poet lookup by pen name and form filter
  const rOne = await invokeHandler(poetsRoute, { url: '/api/poets?username=gulzar', ip: '203.0.113.107' });
  assert.equal(rOne.status, 200);
  assertCommonContract(rOne, 'GET /api/poets?username=gulzar');
  assert.equal(rOne.body.data.poet.pen_name, 'Gulzar');
  assert.ok(rOne.body.data.poet.writings.every((w) => !('body' in w)));

  // 4. Directory listing excludes reader-only profiles with 0 writings
  const rAll = await invokeHandler(poetsRoute, { url: '/api/poets?limit=20', ip: '203.0.113.107' });
  assert.equal(rAll.status, 200);
  assertCommonContract(rAll, 'GET /api/poets (directory)');
  assert.ok(rAll.body.data.poets.length >= 7);
  assert.ok(rAll.body.data.poets.every((p) => p.writings_count > 0));

  // 5. 404 on unknown poet
  const rMissing = await invokeHandler(poetsRoute, { url: '/api/poets?username=nonexistent_poet_xyz', ip: '203.0.113.107' });
  assert.equal(rMissing.status, 404);
  assertCommonContract(rMissing, 'GET /api/poets (404)');
  assert.equal(rMissing.body.error.code, 'NOT_FOUND');

  // 6. Verify poet writings index carries canonical share_url while still omitting body
  assert.ok(ghalib.writings.every((w) => /^https:\/\/lafzon\.in\/mirza-ghalib\/(ghazal|nazm|sher)\/.+$/.test(w.share_url)));

  // 7. Verify per-poet counts match ONLY that poet's own writings (never site-wide totals)
  assert.ok(ghalib.counts && ghalib.counts.all === ghalib.writings.length);
  assert.equal(ghalib.counts.ghazal + ghalib.counts.shayari + ghalib.counts.nazm, ghalib.counts.all);

  // 8. Normalized handle lookup resolves sriom_dash04 -> sriom.dash04 (sriomdash04_0113) with accurate counts
  const rSriom = await invokeHandler(poetsRoute, { url: '/api/poets?username=sriom_dash04', ip: '203.0.113.107' });
  assert.equal(rSriom.status, 200);
  assertCommonContract(rSriom, 'GET /api/poets?username=sriom_dash04');
  assert.equal(rSriom.body.data.poet.pen_name, 'sriom.dash04');
  assert.equal(rSriom.body.data.poet.counts.all, rSriom.body.data.poet.writings.length);
});

test('Canonical unique share URLs resolve cleanly via GET /api/work?poet&type&title across ghazal, nazm, and sher', async () => {
  // 1. Verify every work in DB produces a 100% unique canonical share URL
  const rAll = await invokeHandler(worksRoute, { url: '/api/works?limit=50', ip: '203.0.113.108' });
  assert.equal(rAll.status, 200);
  const allItems = rAll.body.data.items;
  const shareUrls = allItems.map((w) => w.share_url);
  assert.equal(new Set(shareUrls).size, allItems.length, 'Every work must have a unique canonical share URL');
  for (const url of shareUrls) {
    assert.match(url, /^https:\/\/lafzon\.in\/[^/]+\/(ghazal|nazm|sher)\/[^/]+$/);
  }

  // 2. Resolve Roman Ghazal permalink
  const rGhazal = await invokeHandler(workRoute, {
    url: '/api/work?poet=mirza-ghalib&type=ghazal&title=dil-e-naadaan',
    ip: '203.0.113.108'
  });
  assert.equal(rGhazal.status, 200);
  assertCommonContract(rGhazal, 'GET /api/work (ghazal URL)');
  assert.equal(rGhazal.body.data.work.author_username, 'mirza_ghalib');
  assert.equal(rGhazal.body.data.work.form_code, 'ghazal');
  assert.equal(rGhazal.body.data.work.share_url, 'https://lafzon.in/mirza-ghalib/ghazal/dil-e-naadaan');
  assert.ok(rGhazal.body.data.work.body.length > 20);

  // 3. Resolve Hindi Nazm permalink
  const hindiTitle = encodeURIComponent('किताबें-झाँकती-हैं');
  const rNazm = await invokeHandler(workRoute, {
    url: `/api/work?poet=gulzar&type=nazm&title=${hindiTitle}`,
    ip: '203.0.113.108'
  });
  assert.equal(rNazm.status, 200);
  assertCommonContract(rNazm, 'GET /api/work (nazm URL)');
  assert.equal(rNazm.body.data.work.author_username, 'gulzar');
  assert.equal(rNazm.body.data.work.form_code, 'nazm');
  assert.equal(rNazm.body.data.work.share_url, 'https://lafzon.in/gulzar/nazm/किताबें-झाँकती-हैं');

  // 4. Resolve Urdu Sher (shayari) permalink
  const urduTitle = encodeURIComponent('درد-کا-حد-سے-گزرنا');
  const rSher = await invokeHandler(workRoute, {
    url: `/api/work?poet=mirza-ghalib&type=sher&title=${urduTitle}`,
    ip: '203.0.113.108'
  });
  assert.equal(rSher.status, 200);
  assertCommonContract(rSher, 'GET /api/work (sher URL)');
  assert.equal(rSher.body.data.work.author_username, 'mirza_ghalib');
  assert.equal(rSher.body.data.work.form_code, 'shayari');
  assert.equal(rSher.body.data.work.share_path, '/mirza-ghalib/sher/درد-کا-حد-سے-گزرنا');

  // 5. Wrong type for an existing title must return 404
  const rWrongType = await invokeHandler(workRoute, {
    url: '/api/work?poet=mirza-ghalib&type=nazm&title=dil-e-naadaan',
    ip: '203.0.113.108'
  });
  assert.equal(rWrongType.status, 404);
  assertCommonContract(rWrongType, 'GET /api/work (wrong type 404)');
  assert.equal(rWrongType.body.error.code, 'NOT_FOUND');
});

test('Phase 1 Frontend Hydration: js/apiClient hydrates live showcases, works, and search end-to-end', async () => {
  // Wire a live in-process fetch adapter routing directly to real Vercel API handlers + Supabase
  async function liveApiFetch(url) {
    let handler = null;
    if (url.startsWith('/api/showcases')) handler = showcasesRoute;
    else if (url.startsWith('/api/works')) handler = worksRoute;
    else if (url.startsWith('/api/search')) handler = searchRoute;
    assert.ok(handler, `Unexpected URL in Phase 1 hydration test: ${url}`);

    const res = await invokeHandler(handler, { url, ip: '203.0.113.112' });
    return {
      ok: res.status >= 200 && res.status < 300,
      status: res.status,
      json: async () => res.body
    };
  }

  // 1. Live Home Showcases hydration
  const showcasesRes = await apiClient.loadLiveShowcases({
    canUseApi: true,
    fetchFn: liveApiFetch,
    fallbackShowcases: [],
    limit: 5
  });
  assert.equal(showcasesRes.source, 'api');
  assert.equal(showcasesRes.showcases.length, 3);
  for (const shelf of showcasesRes.showcases) {
    assert.equal(shelf.slides.length, 5);
    assert.ok(shelf.slides.every((s) => s.id && s.body && s.author && s.share_url));
  }

  // 2. Live Diwan Works hydration + pagination metadata
  const worksRes = await apiClient.loadLiveWorks({
    canUseApi: true,
    fetchFn: liveApiFetch,
    sort: 'most_liked',
    limit: 10,
    offset: 0,
    fallbackPosts: []
  });
  assert.equal(worksRes.source, 'api');
  assert.equal(worksRes.items.length, 10);
  assert.equal(worksRes.pagination.hasMore, true);
  assert.ok(worksRes.pagination.total >= 16);
  assert.ok(worksRes.items.every((w) => w.id && w.form && w.share_path));

  // 3. Live Global Search hydration
  const searchRes = await apiClient.loadLiveSearch({
    canUseApi: true,
    fetchFn: liveApiFetch,
    q: 'gulzar',
    workLimit: 5,
    fallbackWorks: []
  });
  assert.equal(searchRes.source, 'api');
  assert.ok(searchRes.writers.some((w) => w.username === 'gulzar'));
  assert.ok(searchRes.works.length >= 2);
  assert.ok(searchRes.works.every((w) => w.share_path && w.share_url));
});

test('Phase 2 Auth (Google OAuth + JWT): config, JWT-protected /api/auth/me, cookie auth, and logout work live', async () => {
  // 1. Public OAuth config never leaks secretKey
  const rCfg = await invokeHandler(authConfigRoute, { url: '/api/auth/config', ip: '203.0.113.115' });
  assert.equal(rCfg.status, 200);
  assertCommonContract(rCfg, 'GET /api/auth/config');
  assert.ok(rCfg.body.data.supabaseUrl.startsWith('https://'));
  assert.ok(rCfg.body.data.publishableKey);
  assert.deepEqual(rCfg.body.data.providers, ['google']);

  // 2. Unauthenticated & invalid JWT are rejected with 401
  const rNoAuth = await invokeHandler(authMeRoute, { url: '/api/auth/me', ip: '203.0.113.115' });
  assert.equal(rNoAuth.status, 401);
  assertCommonContract(rNoAuth, 'GET /api/auth/me (401)');

  const rBadJwt = await invokeHandler(authMeRoute, {
    url: '/api/auth/me',
    headers: { authorization: 'Bearer invalid.jwt.token' },
    ip: '203.0.113.115'
  });
  assert.equal(rBadJwt.status, 401);

  // 3. Look up a real profile ID from live Supabase and verify signed Lafzon HS256 JWT via Bearer + Cookie
  const rPoet = await invokeHandler(poetsRoute, { url: '/api/poets?username=mirza_ghalib', ip: '203.0.113.115' });
  assert.equal(rPoet.status, 200);
  const ghalibProfile = rPoet.body.data.poet;

  const signed = signSessionJwt({
    sub: ghalibProfile.id,
    email: 'ghalib@lafzon.in',
    username: ghalibProfile.username,
    pen_name: ghalibProfile.pen_name,
    provider: 'google'
  }, { expiresInSeconds: 300 });

  const rMeBearer = await invokeHandler(authMeRoute, {
    url: '/api/auth/me',
    headers: { authorization: `Bearer ${signed.token}` },
    ip: '203.0.113.115'
  });
  assert.equal(rMeBearer.status, 200);
  assertCommonContract(rMeBearer, 'GET /api/auth/me (Bearer JWT)');
  assert.equal(rMeBearer.body.data.profile.username, 'mirza_ghalib');
  assert.ok(rMeBearer.body.data.stats.worksCount >= 2);

  const rMeCookie = await invokeHandler(authMeRoute, {
    url: '/api/auth/me',
    headers: { cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(signed.token)}` },
    ip: '203.0.113.115'
  });
  assert.equal(rMeCookie.status, 200);
  assert.equal(rMeCookie.body.data.profile.id, ghalibProfile.id);

  // 4. PATCH /api/auth/profile enforces JWT validation (400 on invalid pen_name, without mutating seeded data)
  const rBadProfile = await invokeHandler(authProfileRoute, {
    method: 'PATCH',
    url: '/api/auth/profile',
    headers: { authorization: `Bearer ${signed.token}` },
    body: { pen_name: 'X' },
    ip: '203.0.113.115'
  });
  assert.equal(rBadProfile.status, 400);
  assert.equal(rBadProfile.body.error.code, 'VALIDATION_ERROR');

  // 5. Logout expires HttpOnly cookie
  const rLogout = await invokeHandler(authLogoutRoute, {
    method: 'POST',
    url: '/api/auth/logout',
    ip: '203.0.113.115'
  });
  assert.equal(rLogout.status, 200);
  assert.equal(rLogout.body.data.signedOut, true);
  assert.ok(String(rLogout.headers['set-cookie'] || '').includes('Max-Age=0'));
});

test('SOLID Profile Studio APIs: username availability, conflict 409, published & saved writings work live', async () => {
  // 1. Existing poet username must report available: false
  const rTaken = await invokeHandler(profileCheckRoute, {
    url: '/api/profile/check-username?username=mirza_ghalib',
    ip: '203.0.113.118'
  });
  assert.equal(rTaken.status, 200);
  assertCommonContract(rTaken, 'GET /api/profile/check-username (taken)');
  assert.equal(rTaken.body.data.available, false);

  // 2. Unused valid username must report available: true
  const rFree = await invokeHandler(profileCheckRoute, {
    url: '/api/profile/check-username?username=unused_poet_xyz_99',
    ip: '203.0.113.118'
  });
  assert.equal(rFree.status, 200);
  assert.equal(rFree.body.data.available, true);

  // 3. Look up real Ghalib & Gulzar profiles to test conflict + published/saved lists read-only
  const rGhalib = await invokeHandler(poetsRoute, { url: '/api/poets?username=mirza_ghalib', ip: '203.0.113.118' });
  assert.equal(rGhalib.status, 200);
  const ghalib = rGhalib.body.data.poet;

  const rGulzar = await invokeHandler(poetsRoute, { url: '/api/poets?username=gulzar', ip: '203.0.113.118' });
  assert.equal(rGulzar.status, 200);
  const gulzar = rGulzar.body.data.poet;

  const ghalibJwt = signSessionJwt({
    sub: ghalib.id,
    email: 'ghalib@lafzon.in',
    username: ghalib.username,
    pen_name: ghalib.pen_name,
    provider: 'google'
  }, { expiresInSeconds: 300 }).token;

  // 4. Attempting to claim Gulzar's username as Ghalib must fail with 409 CONFLICT
  const rConflict = await invokeHandler(profileIdentityRoute, {
    method: 'PATCH',
    url: '/api/profile/identity',
    headers: { authorization: `Bearer ${ghalibJwt}` },
    body: { username: gulzar.username },
    ip: '203.0.113.118'
  });
  assert.equal(rConflict.status, 409);
  assert.equal(rConflict.body.error.code, 'CONFLICT');

  // 5. Published writings endpoint returns Ghalib's works with canonical share URLs
  const rWorks = await invokeHandler(profileWorksRoute, {
    url: '/api/profile/works?limit=10',
    headers: { authorization: `Bearer ${ghalibJwt}` },
    ip: '203.0.113.118'
  });
  assert.equal(rWorks.status, 200);
  assertCommonContract(rWorks, 'GET /api/profile/works');
  assert.ok(rWorks.body.data.items.length >= 2);
  assert.ok(rWorks.body.data.items.every((w) => w.share_url && w.share_path));

  // 6. Saved writings endpoint resolves cleanly (via saved_works or work_wahs fallback)
  const rSaved = await invokeHandler(profileSavedRoute, {
    url: '/api/profile/saved?limit=10',
    headers: { authorization: `Bearer ${ghalibJwt}` },
    ip: '203.0.113.118'
  });
  assert.equal(rSaved.status, 200);
  assertCommonContract(rSaved, 'GET /api/profile/saved');
  assert.ok(Array.isArray(rSaved.body.data.items));
  assert.ok(rSaved.body.data.source === 'saved_works' || rSaved.body.data.source === 'work_wahs');
});

test('Consolidated api/index.js router dispatches live direct and Vercel-rewritten requests end-to-end', async () => {
  const rDirect = await invokeHandler(apiRouter, { url: '/api/health', ip: '203.0.113.120' });
  assert.equal(rDirect.status, 200);
  assertCommonContract(rDirect, 'ROUTER direct /api/health');
  assert.equal(rDirect.body.data.connected, true);

  const rRewrite = await invokeHandler(apiRouter, {
    url: '/api/index?__route=poets&username=gulzar',
    query: { __route: 'poets', username: 'gulzar' },
    ip: '203.0.113.120'
  });
  assert.equal(rRewrite.status, 200);
  assertCommonContract(rRewrite, 'ROUTER rewrite ?__route=poets');
  assert.equal(rRewrite.body.data.poet.pen_name, 'Gulzar');
  assert.ok(rRewrite.body.data.poet.writings.length >= 1);
});

test('Rate limiting triggers 429 RATE_LIMIT_EXCEEDED with Retry-After header', async () => {
  // Burst 61 requests from one isolated IP against /api/work (limit = 60/min)
  // Rate limiting executes inside withGetHandler before DB calls, validating real 429 behavior cleanly
  let hit429 = null;
  for (let i = 0; i < 65; i++) {
    const res = await invokeHandler(workRoute, { url: '/api/work?id=invalid', ip: '198.51.100.222' });
    if (res.status === 429) {
      hit429 = res;
      break;
    }
  }
  assert.ok(hit429, 'Expected rate limiter to trigger 429');
  assert.equal(hit429.body.error.code, 'RATE_LIMIT_EXCEEDED');
  assert.ok(Number(hit429.headers['retry-after']) >= 1);
});

test.after(() => {
  console.log('\n--- LIVE API LATENCY SUMMARY ---');
  for (const row of latencyReport) {
    console.log(`  [${row.status}] ${row.endpoint.padEnd(36)} ${String(row.latencyMs).padStart(7)} ms`);
  }
});
