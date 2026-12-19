'use strict';

/**
 * Typed application errors for consistent, safe API error responses.
 * Never exposes internal stack traces or database credentials to callers.
 */

class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details = null) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
  }
}

class ValidationError extends AppError {
  constructor(message, details = null) {
    super(message, 400, 'VALIDATION_ERROR', details);
  }
}

class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required.') {
    super(message, 401, 'UNAUTHORIZED');
  }
}

class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to perform this action.') {
    super(message, 403, 'FORBIDDEN');
  }
}

class ConflictError extends AppError {
  constructor(message = 'This resource already exists.') {
    super(message, 409, 'CONFLICT');
  }
}

class MethodNotAllowedError extends AppError {
  constructor(allowed = ['GET']) {
    super(`Method not allowed. Allowed: ${allowed.join(', ')}`, 405, 'METHOD_NOT_ALLOWED');
    this.allowed = allowed;
  }
}

class NotFoundError extends AppError {
  constructor(message = 'Requested resource was not found.') {
    super(message, 404, 'NOT_FOUND');
  }
}

class RateLimitError extends AppError {
  constructor(retryAfterSeconds = 60) {
    super('Too many requests. Please try again shortly.', 429, 'RATE_LIMIT_EXCEEDED');
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

class DatabaseError extends AppError {
  constructor(message = 'Database query failed.') {
    super(message, 502, 'DATABASE_ERROR');
  }
}

/**
 * Converts any thrown error into a clean HTTP status + JSON payload.
 */
function formatErrorResponse(err) {
  if (err instanceof AppError) {
    const payload = {
      ok: false,
      error: {
        code: err.code,
        message: err.message
      }
    };
    if (err.details) payload.error.details = err.details;
    return { statusCode: err.statusCode, payload };
  }

  return {
    statusCode: 500,
    payload: {
      ok: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected server error occurred.'
      }
    }
  };
}

module.exports = {
  AppError,
  ValidationError,
  UnauthorizedError,
  ForbiddenError,
  ConflictError,
  MethodNotAllowedError,
  NotFoundError,
  RateLimitError,
  DatabaseError,
  formatErrorResponse
};
