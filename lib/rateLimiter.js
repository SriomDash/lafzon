'use strict';

const { RateLimitError } = require('./errors');

/**
 * Lightweight sliding-window IP rate limiter.
 * Stores request timestamps per (bucket + client IP) in memory and prunes stale entries.
 */
const buckets = new Map();
const MAX_TRACKED_KEYS = 5000;

/**
 * Extracts client IP safely from Vercel/proxy headers or socket fallback.
 */
function getClientIp(req) {
  const forwarded = req.headers && req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  const realIp = req.headers && req.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}

/**
 * Enforces max requests per windowMs for a given route bucket.
 * Sets standard X-RateLimit-* headers and throws RateLimitError on overflow.
 */
function enforceRateLimit(req, res, options = {}) {
  const limit = Number.isFinite(options.limit) ? options.limit : 60;
  const windowMs = Number.isFinite(options.windowMs) ? options.windowMs : 60 * 1000;
  const bucket = options.bucket || 'default';

  const now = Date.now();
  const windowStart = now - windowMs;
  const key = `${bucket}:${getClientIp(req)}`;

  // Prevent unbounded memory growth under IP bursts
  if (buckets.size > MAX_TRACKED_KEYS) {
    for (const [k, timestamps] of buckets.entries()) {
      if (!timestamps.length || timestamps[timestamps.length - 1] <= windowStart) {
        buckets.delete(k);
      }
    }
  }

  const recent = (buckets.get(key) || []).filter((ts) => ts > windowStart);

  const resetEpochSec = Math.ceil((now + windowMs) / 1000);
  const remaining = Math.max(0, limit - recent.length - 1);

  if (typeof res.setHeader === 'function') {
    res.setHeader('X-RateLimit-Limit', String(limit));
    res.setHeader('X-RateLimit-Remaining', String(recent.length >= limit ? 0 : remaining));
    res.setHeader('X-RateLimit-Reset', String(resetEpochSec));
  }

  if (recent.length >= limit) {
    const oldestInWindow = recent[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldestInWindow + windowMs - now) / 1000));
    if (typeof res.setHeader === 'function') {
      res.setHeader('Retry-After', String(retryAfterSec));
    }
    throw new RateLimitError(retryAfterSec);
  }

  recent.push(now);
  buckets.set(key, recent);
}

module.exports = {
  enforceRateLimit,
  getClientIp
};
