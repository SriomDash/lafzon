'use strict';

const crypto = require('crypto');
const { getEnvConfig } = require('./env');
const { UnauthorizedError } = require('./errors');

/**
 * Zero-dependency RFC 7519 HS256 JWT utilities using Node's native crypto module.
 * Enforces strict algorithm pinning (HS256 only), constant-time signature checks,
 * issuer verification, and expiration validation.
 */
const JWT_ISSUER = 'lafzon.in';
const JWT_ALG = 'HS256';
const SESSION_COOKIE_NAME = 'lafzon_session';

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlDecode(segment) {
  if (typeof segment !== 'string' || !/^[A-Za-z0-9_-]+$/.test(segment)) {
    throw new UnauthorizedError('Malformed authentication token.');
  }
  const padded = segment + '='.repeat((4 - (segment.length % 4)) % 4);
  const b64 = padded.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(b64, 'base64');
}

/**
 * Derives a 256-bit HMAC signing key from JWT_SECRET (if set) or a domain-separated
 * derivation of SUPABASE_SERCRET_API_KEY so raw credentials are never reused directly.
 */
function getJwtSigningKey() {
  const customSecret = (process.env.JWT_SECRET || '').trim();
  if (customSecret.length >= 16) {
    return crypto.createHmac('sha256', customSecret).update('lafzon:jwt:custom:v1').digest();
  }
  const { secretKey } = getEnvConfig();
  return crypto.createHmac('sha256', secretKey).update('lafzon:jwt:derived:v1').digest();
}

function signHmacSha256(signingInput, key) {
  return base64UrlEncode(crypto.createHmac('sha256', key).update(signingInput).digest());
}

/**
 * Mints a signed Lafzon HS256 session JWT with standard claims (iss, sub, iat, exp, jti).
 */
function signSessionJwt(claims, options = {}) {
  if (!claims || !claims.sub) {
    throw new UnauthorizedError('Cannot sign session token without subject.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const ttlSec = typeof options.expiresInSeconds === 'number' && options.expiresInSeconds > 0
    ? Math.floor(options.expiresInSeconds)
    : 3600;

  const header = { alg: JWT_ALG, typ: 'JWT' };
  const payload = {
    iss: JWT_ISSUER,
    sub: String(claims.sub),
    iat: nowSec,
    exp: nowSec + ttlSec,
    jti: crypto.randomUUID(),
    email: claims.email || '',
    username: claims.username || '',
    pen_name: claims.pen_name || '',
    provider: claims.provider || 'google'
  };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signature = signHmacSha256(signingInput, getJwtSigningKey());

  return {
    token: `${signingInput}.${signature}`,
    expiresIn: ttlSec,
    expiresAt: payload.exp
  };
}

/**
 * Decodes JWT header & payload structurally without trusting the signature.
 * Useful for pre-validating structure, algorithm safety, and expiry before verification.
 */
function decodeJwtUnverified(token) {
  if (typeof token !== 'string') {
    throw new UnauthorizedError('Authentication token must be a string.');
  }
  const trimmed = token.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 3 || parts.some((p) => !p)) {
    throw new UnauthorizedError('Malformed JWT structure.');
  }

  let header;
  let payload;
  try {
    header = JSON.parse(base64UrlDecode(parts[0]).toString('utf8'));
    payload = JSON.parse(base64UrlDecode(parts[1]).toString('utf8'));
  } catch (_err) {
    throw new UnauthorizedError('Unable to decode JWT payload.');
  }

  if (!header || typeof header !== 'object' || !payload || typeof payload !== 'object') {
    throw new UnauthorizedError('Invalid JWT header or payload.');
  }
  if (!header.alg || String(header.alg).toLowerCase() === 'none') {
    throw new UnauthorizedError('Unsupported JWT signing algorithm.');
  }

  return { header, payload, signingInput: `${parts[0]}.${parts[1]}`, signature: parts[2] };
}

/**
 * Verifies a Lafzon-issued HS256 JWT using constant-time HMAC comparison and claim checks.
 */
function verifySessionJwt(token) {
  const { header, payload, signingInput, signature } = decodeJwtUnverified(token);

  if (header.alg !== JWT_ALG) {
    throw new UnauthorizedError('Unexpected JWT algorithm.');
  }

  const expectedSig = signHmacSha256(signingInput, getJwtSigningKey());
  const actualBuf = Buffer.from(signature, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
    throw new UnauthorizedError('Invalid JWT signature.');
  }

  if (payload.iss !== JWT_ISSUER) {
    throw new UnauthorizedError('Invalid JWT issuer.');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new UnauthorizedError('JWT missing subject.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new UnauthorizedError('Session token has expired. Please sign in again.');
  }
  if (typeof payload.nbf === 'number' && payload.nbf > nowSec + 30) {
    throw new UnauthorizedError('Session token is not active yet.');
  }

  return payload;
}

/**
 * Parses a Cookie header string into a key-value map.
 */
function parseCookies(cookieHeader) {
  const map = {};
  if (typeof cookieHeader !== 'string' || !cookieHeader.trim()) return map;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      map[key] = decodeURIComponent(val);
    } catch (_err) {
      map[key] = val;
    }
  }
  return map;
}

/**
 * Extracts a JWT from Authorization: Bearer <token> header or HttpOnly session cookie.
 */
function extractBearerToken(req) {
  const headers = (req && req.headers) || {};
  const authHeader = headers.authorization || headers.Authorization || '';

  if (typeof authHeader === 'string' && authHeader.trim()) {
    const match = authHeader.trim().match(/^Bearer\s+(.+)$/i);
    if (!match || !match[1].trim()) {
      throw new UnauthorizedError('Invalid Authorization header. Expected "Bearer <token>".');
    }
    return match[1].trim();
  }

  const cookies = parseCookies(headers.cookie || headers.Cookie || '');
  if (cookies[SESSION_COOKIE_NAME]) {
    return cookies[SESSION_COOKIE_NAME].trim();
  }

  return null;
}

/**
 * Builds a hardened HttpOnly session cookie string (SameSite=Lax, Secure in production).
 */
function buildSessionCookieHeader(token, maxAgeSeconds = 3600, req = null) {
  const headers = (req && req.headers) || {};
  const proto = String(headers['x-forwarded-proto'] || '').toLowerCase();
  const isSecure = proto === 'https' || process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token || '')}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`
  ];
  if (isSecure) parts.push('Secure');
  return parts.join('; ');
}

module.exports = {
  JWT_ISSUER,
  JWT_ALG,
  SESSION_COOKIE_NAME,
  base64UrlEncode,
  base64UrlDecode,
  signSessionJwt,
  decodeJwtUnverified,
  verifySessionJwt,
  parseCookies,
  extractBearerToken,
  buildSessionCookieHeader
};
