'use strict';

const { MethodNotAllowedError, formatErrorResponse } = require('./errors');
const { enforceRateLimit } = require('./rateLimiter');

/**
 * Parses query params consistently across Vercel Serverless and plain Node HTTP servers.
 */
function extractQuery(req) {
  if (req.query && typeof req.query === 'object') {
    return req.query;
  }
  const url = new URL(req.url || '/', 'http://localhost');
  const params = {};
  for (const [k, v] of url.searchParams.entries()) {
    params[k] = v;
  }
  return params;
}

/**
 * Sends a JSON response with strict no-store headers (zero caching).
 */
function sendJson(res, statusCode, payload) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (typeof res.status === 'function' && typeof res.json === 'function') {
    return res.status(statusCode).json(payload);
  }
  res.statusCode = statusCode;
  res.end(JSON.stringify(payload));
}

/**
 * Repeatable wrapper for all GET API routes.
 * Applies: GET-only enforcement, per-route sliding-window rate limiting,
 * no-cache headers, and centralized try/catch exception handling.
 */
function withGetHandler(handler, options = {}) {
  const rateConfig = {
    bucket: options.bucket || 'api-get',
    limit: options.limit || 60,
    windowMs: options.windowMs || 60 * 1000
  };

  return async function apiRoute(req, res) {
    try {
      if ((req.method || '').toUpperCase() !== 'GET') {
        res.setHeader('Allow', 'GET');
        throw new MethodNotAllowedError(['GET']);
      }

      enforceRateLimit(req, res, rateConfig);

      const query = extractQuery(req);
      const data = await handler({ req, res, query });

      return sendJson(res, 200, { ok: true, data });
    } catch (err) {
      const { statusCode, payload } = formatErrorResponse(err);
      if (statusCode >= 500) {
        console.error(`[API:${rateConfig.bucket}]`, err && err.message ? err.message : err);
      }
      return sendJson(res, statusCode, payload);
    }
  };
}

module.exports = {
  withGetHandler,
  sendJson
};
