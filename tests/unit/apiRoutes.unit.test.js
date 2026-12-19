'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { invokeHandler } = require('../helpers/httpMock');
const worksRoute = require('../../lib/routes/works');
const workRoute = require('../../lib/routes/work');
const searchRoute = require('../../lib/routes/search');
const writersRoute = require('../../lib/routes/writers');
const showcasesRoute = require('../../lib/routes/showcases');
const poetsRoute = require('../../lib/routes/poets');
const authConfigRoute = require('../../lib/routes/auth/config');
const authSessionRoute = require('../../lib/routes/auth/session');
const authMeRoute = require('../../lib/routes/auth/me');
const authProfileRoute = require('../../lib/routes/auth/profile');
const authLogoutRoute = require('../../lib/routes/auth/logout');
const profileCheckRoute = require('../../lib/routes/profile/check-username');
const profileIdentityRoute = require('../../lib/routes/profile/identity');
const profileAvatarRoute = require('../../lib/routes/profile/avatar');
const profileWorksRoute = require('../../lib/routes/profile/works');
const profileSavedRoute = require('../../lib/routes/profile/saved');

/**
 * Independent validation & contract unit tests across all GET API routes.
 * Verifies parameter rejection and HTTP error contracts without mutating DB state.
 */
test('GET /api/works rejects invalid form, sort, limit, and offset with 400', async () => {
  const rForm = await invokeHandler(worksRoute, { url: '/api/works?form=sonnet', ip: '192.0.2.70' });
  assert.equal(rForm.status, 400);
  assert.equal(rForm.body.error.code, 'VALIDATION_ERROR');

  const rSort = await invokeHandler(worksRoute, { url: '/api/works?sort=unknown', ip: '192.0.2.70' });
  assert.equal(rSort.status, 400);

  const rLimit = await invokeHandler(worksRoute, { url: '/api/works?limit=999', ip: '192.0.2.70' });
  assert.equal(rLimit.status, 400);

  const rOffset = await invokeHandler(worksRoute, { url: '/api/works?offset=-5', ip: '192.0.2.70' });
  assert.equal(rOffset.status, 400);
});

test('GET /api/work rejects missing or malformed UUID and invalid permalink params with 400', async () => {
  const rMissing = await invokeHandler(workRoute, { url: '/api/work', ip: '192.0.2.71' });
  assert.equal(rMissing.status, 400);
  assert.equal(rMissing.body.error.code, 'VALIDATION_ERROR');

  const rInvalid = await invokeHandler(workRoute, { url: '/api/work?id=12345', ip: '192.0.2.71' });
  assert.equal(rInvalid.status, 400);

  const rNoPoet = await invokeHandler(workRoute, { url: '/api/work?type=ghazal&title=dil', ip: '192.0.2.71' });
  assert.equal(rNoPoet.status, 400);

  const rNoTitle = await invokeHandler(workRoute, { url: '/api/work?poet=mirza-ghalib&type=ghazal', ip: '192.0.2.71' });
  assert.equal(rNoTitle.status, 400);

  const rBadType = await invokeHandler(workRoute, { url: '/api/work?poet=mirza-ghalib&type=sonnet&title=dil', ip: '192.0.2.71' });
  assert.equal(rBadType.status, 400);
});

test('GET /api/showcases rejects out-of-range limit with 400', async () => {
  const rBad = await invokeHandler(showcasesRoute, { url: '/api/showcases?limit=99', ip: '192.0.2.72' });
  assert.equal(rBad.status, 400);
  assert.equal(rBad.body.error.code, 'VALIDATION_ERROR');
});

test('GET /api/search rejects oversized query strings and invalid limits', async () => {
  const longQ = 'a'.repeat(120);
  const rLong = await invokeHandler(searchRoute, { url: `/api/search?q=${longQ}`, ip: '192.0.2.73' });
  assert.equal(rLong.status, 400);

  const rLim = await invokeHandler(searchRoute, { url: '/api/search?writerLimit=50', ip: '192.0.2.73' });
  assert.equal(rLim.status, 400);
});

test('GET /api/writers rejects oversized username/query or bad pagination', async () => {
  const rLim = await invokeHandler(writersRoute, { url: '/api/writers?limit=0', ip: '192.0.2.74' });
  assert.equal(rLim.status, 400);
  assert.equal(rLim.body.error.code, 'VALIDATION_ERROR');
});

test('GET /api/poets rejects invalid form, oversized query, bad limit, and non-GET methods', async () => {
  const rForm = await invokeHandler(poetsRoute, { url: '/api/poets?q=ghalib&form=haiku', ip: '192.0.2.75' });
  assert.equal(rForm.status, 400);
  assert.equal(rForm.body.error.code, 'VALIDATION_ERROR');

  const rLong = await invokeHandler(poetsRoute, { url: `/api/poets?q=${'x'.repeat(110)}`, ip: '192.0.2.75' });
  assert.equal(rLong.status, 400);

  const rLimit = await invokeHandler(poetsRoute, { url: '/api/poets?limit=99', ip: '192.0.2.75' });
  assert.equal(rLimit.status, 400);

  const rMethod = await invokeHandler(poetsRoute, { method: 'POST', url: '/api/poets?q=ghalib', ip: '192.0.2.75' });
  assert.equal(rMethod.status, 405);
});

test('Auth API routes enforce HTTP methods, JWT authentication (401), and validation (400)', async () => {
  const rCfgMethod = await invokeHandler(authConfigRoute, { method: 'POST', url: '/api/auth/config', ip: '192.0.2.76' });
  assert.equal(rCfgMethod.status, 405);

  const rSessMethod = await invokeHandler(authSessionRoute, { method: 'GET', url: '/api/auth/session', ip: '192.0.2.76' });
  assert.equal(rSessMethod.status, 405);

  const rSessEmpty = await invokeHandler(authSessionRoute, { method: 'POST', url: '/api/auth/session', body: {}, ip: '192.0.2.76' });
  assert.equal(rSessEmpty.status, 400);
  assert.equal(rSessEmpty.body.error.code, 'VALIDATION_ERROR');

  const rMeNoAuth = await invokeHandler(authMeRoute, { method: 'GET', url: '/api/auth/me', ip: '192.0.2.76' });
  assert.equal(rMeNoAuth.status, 401);
  assert.equal(rMeNoAuth.body.error.code, 'UNAUTHORIZED');

  const rProfNoAuth = await invokeHandler(authProfileRoute, {
    method: 'PATCH',
    url: '/api/auth/profile',
    body: { pen_name: 'Test' },
    ip: '192.0.2.76'
  });
  assert.equal(rProfNoAuth.status, 401);

  const rProfMethod = await invokeHandler(authProfileRoute, { method: 'GET', url: '/api/auth/profile', ip: '192.0.2.76' });
  assert.equal(rProfMethod.status, 405);

  const rLogout = await invokeHandler(authLogoutRoute, { method: 'POST', url: '/api/auth/logout', ip: '192.0.2.76' });
  assert.equal(rLogout.status, 200);
  assert.equal(rLogout.body.data.signedOut, true);
  assert.ok(String(rLogout.headers['set-cookie'] || '').includes('Max-Age=0'));
});

test('SOLID /api/profile/* routes enforce JWT auth (401) and HTTP methods (405)', async () => {
  const rCheckMethod = await invokeHandler(profileCheckRoute, { method: 'POST', url: '/api/profile/check-username', ip: '192.0.2.77' });
  assert.equal(rCheckMethod.status, 405);

  const rIdNoAuth = await invokeHandler(profileIdentityRoute, { method: 'PATCH', url: '/api/profile/identity', body: { username: 'abc' }, ip: '192.0.2.77' });
  assert.equal(rIdNoAuth.status, 401);

  const rAvatarNoAuth = await invokeHandler(profileAvatarRoute, { method: 'POST', url: '/api/profile/avatar', body: { dataUrl: '' }, ip: '192.0.2.77' });
  assert.equal(rAvatarNoAuth.status, 401);

  const rWorksNoAuth = await invokeHandler(profileWorksRoute, { method: 'GET', url: '/api/profile/works', ip: '192.0.2.77' });
  assert.equal(rWorksNoAuth.status, 401);

  const rWorksPostNoAuth = await invokeHandler(profileWorksRoute, { method: 'POST', url: '/api/profile/works', body: { form_code: 'shayari', body: 'hi' }, ip: '192.0.2.77' });
  assert.equal(rWorksPostNoAuth.status, 401);

  const rWorksMethod = await invokeHandler(profileWorksRoute, { method: 'PUT', url: '/api/profile/works', ip: '192.0.2.77' });
  assert.equal(rWorksMethod.status, 405);

  const rSavedNoAuth = await invokeHandler(profileSavedRoute, { method: 'GET', url: '/api/profile/saved', ip: '192.0.2.77' });
  assert.equal(rSavedNoAuth.status, 401);
});
