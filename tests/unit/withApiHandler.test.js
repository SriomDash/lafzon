'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { withGetHandler } = require('../../lib/withApiHandler');
const { ValidationError } = require('../../lib/errors');
const { invokeHandler } = require('../helpers/httpMock');

test('withGetHandler returns 200 with strict no-store headers on valid GET', async () => {
  const route = withGetHandler(
    async ({ query }) => ({ echo: query.q || 'empty' }),
    { bucket: `unit-wrap-ok-${Date.now()}`, limit: 20 }
  );

  const res = await invokeHandler(route, { url: '/api/test?q=shayari', ip: '192.0.2.50' });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { ok: true, data: { echo: 'shayari' } });
  assert.equal(res.headers['cache-control'], 'no-store, no-cache, must-revalidate');
  assert.equal(res.headers['pragma'], 'no-cache');
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
});

test('withGetHandler rejects non-GET methods with 405 and Allow header', async () => {
  const route = withGetHandler(async () => ({}), { bucket: `unit-wrap-405-${Date.now()}` });

  for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) {
    const res = await invokeHandler(route, { method, url: '/api/test', ip: '192.0.2.51' });
    assert.equal(res.status, 405);
    assert.equal(res.headers['allow'], 'GET');
    assert.equal(res.body.error.code, 'METHOD_NOT_ALLOWED');
  }
});

test('withGetHandler handles typed ValidationError and unexpected errors safely', async () => {
  const badRoute = withGetHandler(
    async () => {
      throw new ValidationError('Missing id');
    },
    { bucket: `unit-wrap-400-${Date.now()}` }
  );
  const r400 = await invokeHandler(badRoute, { ip: '192.0.2.52' });
  assert.equal(r400.status, 400);
  assert.equal(r400.body.error.code, 'VALIDATION_ERROR');

  const origErr = console.error;
  console.error = () => {};
  try {
    const crashRoute = withGetHandler(
      async () => {
        throw new Error('secret crash detail');
      },
      { bucket: `unit-wrap-500-${Date.now()}` }
    );
    const r500 = await invokeHandler(crashRoute, { ip: '192.0.2.53' });
    assert.equal(r500.status, 500);
    assert.equal(r500.body.error.code, 'INTERNAL_ERROR');
    assert.equal(r500.body.error.message.includes('secret'), false);
  } finally {
    console.error = origErr;
  }
});

test('withGetHandler supports pre-parsed req.query (Vercel runtime)', async () => {
  const route = withGetHandler(
    async ({ query }) => ({ form: query.form }),
    { bucket: `unit-wrap-q-${Date.now()}` }
  );

  const res = await invokeHandler(route, { query: { form: 'ghazal' }, ip: '192.0.2.54' });
  assert.equal(res.status, 200);
  assert.equal(res.body.data.form, 'ghazal');
});
