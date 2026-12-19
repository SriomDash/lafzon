'use strict';

const { ValidationError, MethodNotAllowedError, formatErrorResponse } = require('./errors');
const { enforceRateLimit } = require('./rateLimiter');
const { verifyRequestAuth } = require('./authService');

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
 * Safely parses JSON request bodies across Vercel Serverless and plain Node streams.
 */
async function parseJsonBody(req, maxBytes = 16384) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
      return req.body;
    }
    const rawStr = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : String(req.body);
    if (!rawStr.trim()) return {};
    try {
      const parsed = JSON.parse(rawStr);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new ValidationError('Request body must be a JSON object.');
      }
      return parsed;
    } catch (err) {
      if (err instanceof ValidationError) throw err;
      throw new ValidationError('Invalid JSON request body.');
    }
  }

  if (typeof req.on !== 'function') {
    return {};
  }

  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buf.length;
      if (total > maxBytes) {
        reject(new ValidationError('Request body exceeds maximum allowed size.'));
        return;
      }
      chunks.push(buf);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new ValidationError('Request body must be a JSON object.'));
          return;
        }
        resolve(parsed);
      } catch (_err) {
        reject(new ValidationError('Invalid JSON request body.'));
      }
    });
    req.on('error', () => reject(new ValidationError('Failed to read request body.')));
  });
}

/**
 * General modular API wrapper supporting GET/POST/PATCH/DELETE, optional JWT auth,
 * sliding-window rate limiting, no-cache headers, and centralized error handling.
 */
function withApiHandler(handler, options = {}) {
  const allowedMethods = (Array.isArray(options.methods) && options.methods.length
    ? options.methods
    : ['GET']).map((m) => String(m).toUpperCase());

  const rateConfig = {
    bucket: options.bucket || 'api',
    limit: options.limit || 60,
    windowMs: options.windowMs || 60 * 1000
  };
  const requireAuth = Boolean(options.requireAuth);
  const maxBodyBytes = typeof options.maxBodyBytes === 'number' && options.maxBodyBytes > 0
    ? options.maxBodyBytes
    : 16384;

  return async function apiRoute(req, res) {
    try {
      const method = (req.method || '').toUpperCase();
      if (!allowedMethods.includes(method)) {
        res.setHeader('Allow', allowedMethods.join(', '));
        throw new MethodNotAllowedError(allowedMethods);
      }

      enforceRateLimit(req, res, rateConfig);

      const auth = requireAuth ? await verifyRequestAuth(req) : null;
      const query = extractQuery(req);
      const body = method === 'GET' || method === 'HEAD' ? {} : await parseJsonBody(req, maxBodyBytes);
      const data = await handler({ req, res, method, query, body, auth });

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

/**
 * Repeatable wrapper for all GET API routes.
 * Applies: GET-only enforcement, per-route sliding-window rate limiting,
 * no-cache headers, and centralized try/catch exception handling.
 */
function withGetHandler(handler, options = {}) {
  return withApiHandler(handler, {
    ...options,
    methods: ['GET'],
    bucket: options.bucket || 'api-get',
    requireAuth: false
  });
}

module.exports = {
  withApiHandler,
  withGetHandler,
  parseJsonBody,
  sendJson
};
