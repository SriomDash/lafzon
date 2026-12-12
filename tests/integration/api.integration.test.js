'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { getEnvConfig } = require('../../lib/env');
const { invokeHandler } = require('../helpers/httpMock');

const healthRoute = require('../../api/health');
const showcasesRoute = require('../../api/showcases');
const worksRoute = require('../../api/works');
const workRoute = require('../../api/work');
const searchRoute = require('../../api/search');
const writersRoute = require('../../api/writers');

const MAX_LATENCY_MS = 8000;
const latencyReport = [];
let firstWorkId = null;

function assertCommonContract(res, label) {
  assert.equal(res.headers['content-type'], 'application/json; charset=utf-8', `${label}: content-type`);
  assert.equal(res.headers['cache-control'], 'no-store, no-cache, must-revalidate', `${label}: no-store`);
  assert.equal(res.headers['x-content-type-options'], 'nosniff', `${label}: nosniff`);
  assert.ok(res.headers['x-ratelimit-limit'], `${label}: X-RateLimit-Limit missing`);
  assert.ok(res.durationMs < MAX_LATENCY_MS, `${label}: latency ${res.durationMs}ms exceeded ${MAX_LATENCY_MS}ms`);

  // Verify secret key never leaks in any serialized response
  const { secretKey } = getEnvConfig();
  assert.equal(JSON.stringify(res.body).includes(secretKey), false, `${label}: secret key leaked`);

  latencyReport.push({ endpoint: label, status: res.status, latencyMs: res.durationMs });
}

test('GET /api/health verifies live Supabase connectivity and latency', async () => {
  const res = await invokeHandler(healthRoute, { url: '/api/health', ip: '203.0.113.101' });
  assert.equal(res.status, 200);
  assertCommonContract(res, 'GET /api/health');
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
