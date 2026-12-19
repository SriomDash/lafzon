'use strict';

const fs = require('fs');
const path = require('path');
const test = require('node:test');
const assert = require('node:assert/strict');

const apiRouter = require('../../api/index');
const { invokeHandler } = require('../helpers/httpMock');

const ROOT = path.resolve(__dirname, '..', '..');
const VERCEL_HOBBY_MAX_FUNCTIONS = 12;

function countJsFilesRecursive(dir) {
  let count = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) count += countJsFilesRecursive(full);
    else if (entry.isFile() && entry.name.endsWith('.js')) count += 1;
  }
  return count;
}

test('Vercel Hobby guardrail: api/ stays strictly within the 12-function limit (single router)', () => {
  const fnCount = countJsFilesRecursive(path.join(ROOT, 'api'));
  assert.ok(
    fnCount <= VERCEL_HOBBY_MAX_FUNCTIONS,
    `Vercel Hobby allows at most ${VERCEL_HOBBY_MAX_FUNCTIONS} serverless functions, found ${fnCount} in api/`
  );
  assert.equal(fnCount, 1, 'Expected only 1 consolidated serverless router (api/index.js) in api/');
});

test('api/index.js resolves direct URLs, Vercel ?__route rewrites, and returns 404 on unknown endpoints', async () => {
  // 1. Direct URL dispatch (validation error proves it reached lib/routes/work.js)
  const direct = await invokeHandler(apiRouter, { url: '/api/work?id=invalid', ip: '192.0.2.90' });
  assert.equal(direct.status, 400);
  assert.equal(direct.body.error.code, 'VALIDATION_ERROR');

  // 2. Vercel rewrite style: /api/index?__route=profile/saved
  const rewritten = await invokeHandler(apiRouter, {
    url: '/api/index?__route=profile/saved&limit=5',
    query: { __route: 'profile/saved', limit: '5' },
    ip: '192.0.2.90'
  });
  assert.equal(rewritten.status, 401);
  assert.equal(rewritten.body.error.code, 'UNAUTHORIZED');

  // 3. Trailing slash normalization
  const trailing = await invokeHandler(apiRouter, {
    method: 'POST',
    url: '/api/auth/logout/',
    ip: '192.0.2.90'
  });
  assert.equal(trailing.status, 200);
  assert.equal(trailing.body.data.signedOut, true);

  // 4. Unknown endpoint returns clean 404 NOT_FOUND with no-store headers
  const unknown = await invokeHandler(apiRouter, { url: '/api/nonexistent/route', ip: '192.0.2.90' });
  assert.equal(unknown.status, 404);
  assert.equal(unknown.body.error.code, 'NOT_FOUND');
  assert.equal(unknown.headers['cache-control'], 'no-store, no-cache, must-revalidate');
});
