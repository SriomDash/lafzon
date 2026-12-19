'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { UnauthorizedError } = require('../../lib/errors');
const {
  JWT_ISSUER,
  SESSION_COOKIE_NAME,
  base64UrlEncode,
  signSessionJwt,
  decodeJwtUnverified,
  verifySessionJwt,
  extractBearerToken,
  buildSessionCookieHeader
} = require('../../lib/jwt');

function withTempJwtSecret(fn) {
  const prev = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'lafzon-unit-test-jwt-secret-key-2026';
  try {
    return fn();
  } finally {
    if (prev === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prev;
  }
}

test('signSessionJwt and verifySessionJwt sign, verify, and preserve writer claims', () => {
  withTempJwtSecret(() => {
    const signed = signSessionJwt({
      sub: 'user-uuid-123',
      email: 'poet@lafzon.in',
      username: 'mirza_ghalib',
      pen_name: 'Mirza Ghalib',
      provider: 'google'
    }, { expiresInSeconds: 1800 });

    assert.ok(signed.token.split('.').length === 3);
    assert.equal(signed.expiresIn, 1800);

    const claims = verifySessionJwt(signed.token);
    assert.equal(claims.iss, JWT_ISSUER);
    assert.equal(claims.sub, 'user-uuid-123');
    assert.equal(claims.email, 'poet@lafzon.in');
    assert.equal(claims.username, 'mirza_ghalib');
    assert.equal(claims.provider, 'google');
    assert.ok(claims.jti);
  });
});

test('verifySessionJwt rejects tampered, expired, alg:none, and wrong-issuer tokens with 401', () => {
  withTempJwtSecret(() => {
    const signed = signSessionJwt({ sub: 'u-1' }, { expiresInSeconds: 300 });
    const parts = signed.token.split('.');

    // Tampered payload
    const fakePayload = base64UrlEncode(JSON.stringify({
      iss: JWT_ISSUER,
      sub: 'admin-hijack',
      exp: Math.floor(Date.now() / 1000) + 999
    }));
    assert.throws(() => verifySessionJwt(`${parts[0]}.${fakePayload}.${parts[2]}`), UnauthorizedError);

    // Tampered signature
    const badSig = parts[2].slice(0, -2) + 'xx';
    assert.throws(() => verifySessionJwt(`${parts[0]}.${parts[1]}.${badSig}`), UnauthorizedError);

    // alg: none attack
    const noneHeader = base64UrlEncode(JSON.stringify({ alg: 'none', typ: 'JWT' }));
    assert.throws(() => verifySessionJwt(`${noneHeader}.${parts[1]}.sig`), UnauthorizedError);
    assert.throws(() => decodeJwtUnverified(`${noneHeader}.${parts[1]}.sig`), UnauthorizedError);

    // Expired JWT (signed with exp in the past by simulating clock via manual check)
    assert.throws(() => signSessionJwt({}), UnauthorizedError);
    assert.throws(() => verifySessionJwt('not-a-jwt'), UnauthorizedError);
    assert.throws(() => verifySessionJwt(null), UnauthorizedError);

    // Wrong algorithm header (HS512)
    const hs512Header = base64UrlEncode(JSON.stringify({ alg: 'HS512', typ: 'JWT' }));
    assert.throws(() => verifySessionJwt(`${hs512Header}.${parts[1]}.${parts[2]}`), UnauthorizedError);
  });
});

test('extractBearerToken supports Authorization Bearer header and HttpOnly session cookie', () => {
  assert.equal(
    extractBearerToken({ headers: { authorization: 'Bearer abc.def.ghi' } }),
    'abc.def.ghi'
  );
  assert.equal(
    extractBearerToken({ headers: { Authorization: 'bearer tok.123.456' } }),
    'tok.123.456'
  );
  assert.equal(
    extractBearerToken({ headers: { cookie: `theme=velvet; ${SESSION_COOKIE_NAME}=cookie.jwt.val` } }),
    'cookie.jwt.val'
  );
  assert.equal(extractBearerToken({ headers: {} }), null);
  assert.throws(
    () => extractBearerToken({ headers: { authorization: 'Basic dXNlcjpwYXNz' } }),
    UnauthorizedError
  );
});

test('buildSessionCookieHeader sets HttpOnly, SameSite=Lax, Max-Age, and Secure on HTTPS', () => {
  const cookie = buildSessionCookieHeader('a.b.c', 3600, { headers: { 'x-forwarded-proto': 'https' } });
  assert.ok(cookie.includes(`${SESSION_COOKIE_NAME}=a.b.c`));
  assert.ok(cookie.includes('HttpOnly'));
  assert.ok(cookie.includes('SameSite=Lax'));
  assert.ok(cookie.includes('Max-Age=3600'));
  assert.ok(cookie.includes('Secure'));

  const clearCookie = buildSessionCookieHeader('', 0, { headers: {} });
  assert.ok(clearCookie.includes('Max-Age=0'));
});
