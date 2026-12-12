'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { RateLimitError } = require('../../lib/errors');
const { enforceRateLimit, getClientIp } = require('../../lib/rateLimiter');

test('getClientIp resolves x-forwarded-for, x-real-ip, and socket fallback', () => {
  assert.equal(
    getClientIp({ headers: { 'x-forwarded-for': '203.0.113.1, 10.0.0.1' } }),
    '203.0.113.1'
  );
  assert.equal(getClientIp({ headers: { 'x-real-ip': '198.51.100.7' } }), '198.51.100.7');
  assert.equal(getClientIp({ headers: {}, socket: { remoteAddress: '127.0.0.1' } }), '127.0.0.1');
  assert.equal(getClientIp({}), 'unknown');
});

test('enforceRateLimit sets X-RateLimit headers and blocks after limit is reached', () => {
  const headers = {};
  const res = {
    setHeader(k, v) {
      headers[k] = v;
    }
  };
  const req = { headers: { 'x-forwarded-for': '192.0.2.44' } };
  const opts = { bucket: `unit-rl-${Date.now()}`, limit: 3, windowMs: 60000 };

  enforceRateLimit(req, res, opts);
  assert.equal(headers['X-RateLimit-Limit'], '3');
  assert.equal(headers['X-RateLimit-Remaining'], '2');

  enforceRateLimit(req, res, opts);
  assert.equal(headers['X-RateLimit-Remaining'], '1');

  enforceRateLimit(req, res, opts);
  assert.equal(headers['X-RateLimit-Remaining'], '0');

  assert.throws(() => enforceRateLimit(req, res, opts), RateLimitError);
  assert.ok(Number(headers['Retry-After']) >= 1);
});

test('enforceRateLimit isolates separate client IPs cleanly', () => {
  const bucket = `unit-iso-${Date.now()}`;
  const noopRes = { setHeader() {} };

  enforceRateLimit({ headers: { 'x-forwarded-for': '192.0.2.10' } }, noopRes, { bucket, limit: 1, windowMs: 60000 });
  assert.doesNotThrow(() => {
    enforceRateLimit({ headers: { 'x-forwarded-for': '192.0.2.11' } }, noopRes, { bucket, limit: 1, windowMs: 60000 });
  });
});
