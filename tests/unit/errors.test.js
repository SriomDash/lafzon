'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  AppError,
  ValidationError,
  MethodNotAllowedError,
  NotFoundError,
  RateLimitError,
  DatabaseError,
  formatErrorResponse
} = require('../../lib/errors');

test('typed AppError subclasses carry expected status codes and error codes', () => {
  const valErr = new ValidationError('Bad input', { field: 'form' });
  assert.equal(valErr.statusCode, 400);
  assert.equal(valErr.code, 'VALIDATION_ERROR');
  assert.deepEqual(valErr.details, { field: 'form' });

  const methodErr = new MethodNotAllowedError(['GET']);
  assert.equal(methodErr.statusCode, 405);
  assert.equal(methodErr.code, 'METHOD_NOT_ALLOWED');
  assert.deepEqual(methodErr.allowed, ['GET']);

  const notFound = new NotFoundError('No poem found');
  assert.equal(notFound.statusCode, 404);
  assert.equal(notFound.code, 'NOT_FOUND');

  const rateErr = new RateLimitError(42);
  assert.equal(rateErr.statusCode, 429);
  assert.equal(rateErr.code, 'RATE_LIMIT_EXCEEDED');
  assert.equal(rateErr.retryAfterSeconds, 42);

  const dbErr = new DatabaseError('Query failed');
  assert.equal(dbErr.statusCode, 502);
  assert.equal(dbErr.code, 'DATABASE_ERROR');

  const baseErr = new AppError('Custom', 418, 'TEAPOT');
  assert.equal(baseErr.isOperational, true);
});

test('formatErrorResponse formats operational errors cleanly', () => {
  const res = formatErrorResponse(new ValidationError('Invalid form', { allowed: ['ghazal'] }));
  assert.equal(res.statusCode, 400);
  assert.deepEqual(res.payload, {
    ok: false,
    error: {
      code: 'VALIDATION_ERROR',
      message: 'Invalid form',
      details: { allowed: ['ghazal'] }
    }
  });
});

test('formatErrorResponse masks unexpected internal errors without leaking internals', () => {
  const res = formatErrorResponse(new Error('sensitive postgres password leaked'));
  assert.equal(res.statusCode, 500);
  assert.equal(res.payload.ok, false);
  assert.equal(res.payload.error.code, 'INTERNAL_ERROR');
  assert.equal(res.payload.error.message.includes('password'), false);
});
