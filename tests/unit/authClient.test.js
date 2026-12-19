'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const authClient = require('../../js/authClient');

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

test('generatePkcePair and buildGoogleOAuthUrl construct valid S256 Google OAuth redirect URL', async () => {
  const pair = await authClient.generatePkcePair(globalThis.crypto);
  assert.ok(pair.codeVerifier.length >= 32);
  assert.ok(pair.codeChallenge.length >= 32);
  assert.notEqual(pair.codeVerifier, pair.codeChallenge);

  const url = authClient.buildGoogleOAuthUrl({
    supabaseUrl: 'https://demo.supabase.co/',
    redirectTo: 'https://lafzon.in/diwan',
    codeChallenge: pair.codeChallenge
  });
  const parsed = new URL(url);
  assert.equal(parsed.origin, 'https://demo.supabase.co');
  assert.equal(parsed.pathname, '/auth/v1/authorize');
  assert.equal(parsed.searchParams.get('provider'), 'google');
  assert.equal(parsed.searchParams.get('redirect_to'), 'https://lafzon.in/diwan');
  assert.equal(parsed.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(parsed.searchParams.get('code_challenge'), pair.codeChallenge);
});

test('parseOAuthCallbackFromLocation handles PKCE code, implicit access_token, and errors', () => {
  assert.deepEqual(
    authClient.parseOAuthCallbackFromLocation('?code=abc123', ''),
    { kind: 'pkce', code: 'abc123' }
  );
  assert.deepEqual(
    authClient.parseOAuthCallbackFromLocation('', '#access_token=jwt.tok.val&refresh_token=ref1'),
    { kind: 'implicit', accessToken: 'jwt.tok.val', refreshToken: 'ref1' }
  );
  assert.deepEqual(
    authClient.parseOAuthCallbackFromLocation('?error=access_denied&error_description=Cancelled', ''),
    { kind: 'error', error: 'access_denied', errorDescription: 'Cancelled' }
  );
  assert.equal(authClient.parseOAuthCallbackFromLocation('?q=ghalib', ''), null);
});

test('startGoogleSignIn, completeOAuthCallback, fetchCurrentSession, updateProfile, and signOut work end-to-end', async () => {
  const localStore = createMemoryStorage();
  const sessionStore = createMemoryStorage();
  let redirectedUrl = '';

  // 1. Start Google OAuth
  const startRes = await authClient.startGoogleSignIn({
    fetchFn: async (url) => {
      assert.equal(url, '/api/auth/config');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          data: { supabaseUrl: 'https://demo.supabase.co', publishableKey: 'pub' }
        })
      };
    },
    sessionStorage: sessionStore,
    locationObj: { origin: 'https://lafzon.in', pathname: '/diwan' },
    cryptoApi: globalThis.crypto,
    onRedirect: (u) => { redirectedUrl = u; }
  });

  assert.ok(redirectedUrl.startsWith('https://demo.supabase.co/auth/v1/authorize?'));
  assert.equal(redirectedUrl, startRes.authUrl);
  assert.ok(sessionStore.getItem(authClient.STORAGE_PKCE_KEY));

  // 2. Complete OAuth PKCE callback -> stores signed Lafzon JWT
  const cbRes = await authClient.completeOAuthCallback({
    search: '?code=google-auth-code',
    hash: '',
    localStorage: localStore,
    sessionStorage: sessionStore,
    fetchFn: async (url, init) => {
      assert.equal(url, '/api/auth/session');
      assert.equal(init.method, 'POST');
      const sent = JSON.parse(init.body);
      assert.equal(sent.code, 'google-auth-code');
      assert.ok(sent.codeVerifier);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          data: {
            token: 'lafzon.signed.jwt',
            expiresAt: Math.floor(Date.now() / 1000) + 3600,
            user: { id: 'u1', email: 'writer@gmail.com', provider: 'google' },
            profile: { id: 'u1', username: 'writer_1', pen_name: 'Writer One', bio: '' }
          }
        })
      };
    }
  });

  assert.equal(cbRes.handled, true);
  assert.equal(cbRes.error, null);
  assert.equal(authClient.getStoredToken(localStore), 'lafzon.signed.jwt');
  assert.deepEqual(authClient.getAuthHeaders(localStore), { Authorization: 'Bearer lafzon.signed.jwt' });

  // 3. Fetch current session sends Authorization: Bearer <jwt>
  const meRes = await authClient.fetchCurrentSession({
    localStorage: localStore,
    fetchFn: async (url, init) => {
      assert.equal(url, '/api/auth/me');
      assert.equal(init.headers.Authorization, 'Bearer lafzon.signed.jwt');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          data: {
            user: { id: 'u1', email: 'writer@gmail.com', provider: 'google' },
            profile: { id: 'u1', username: 'writer_1', pen_name: 'Writer One', bio: '' },
            stats: { worksCount: 2, wahsGivenCount: 5 }
          }
        })
      };
    }
  });
  assert.equal(meRes.authenticated, true);
  assert.equal(meRes.session.stats.worksCount, 2);

  // 4. Update profile sends PATCH with Authorization: Bearer <jwt>
  const updated = await authClient.updateProfile({
    pen_name: 'Mirza New',
    bio: 'New bio',
    localStorage: localStore,
    fetchFn: async (url, init) => {
      assert.equal(url, '/api/auth/profile');
      assert.equal(init.method, 'PATCH');
      assert.equal(init.headers.Authorization, 'Bearer lafzon.signed.jwt');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          data: { profile: { id: 'u1', username: 'writer_1', pen_name: 'Mirza New', bio: 'New bio' } }
        })
      };
    }
  });
  assert.equal(updated.pen_name, 'Mirza New');

  // 5. Sign out clears stored JWT and calls POST /api/auth/logout
  let logoutCalled = false;
  await authClient.signOut({
    localStorage: localStore,
    fetchFn: async (url, init) => {
      assert.equal(url, '/api/auth/logout');
      assert.equal(init.method, 'POST');
      logoutCalled = true;
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    }
  });
  assert.equal(logoutCalled, true);
  assert.equal(authClient.getStoredToken(localStore), '');
});
