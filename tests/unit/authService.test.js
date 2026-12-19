'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { ValidationError, UnauthorizedError, NotFoundError } = require('../../lib/errors');
const { base64UrlEncode, signSessionJwt } = require('../../lib/jwt');

function createChain(result) {
  const chain = {
    select: () => chain,
    insert: () => chain,
    update: () => chain,
    eq: () => chain,
    ilike: () => chain,
    maybeSingle: () => Promise.resolve(result),
    single: () => Promise.resolve(result),
    then: (onFulfilled, onRejected) => Promise.resolve(result).then(onFulfilled, onRejected)
  };
  return chain;
}

function loadAuthServiceWithMocks({ publicClient, secretClient, envConfig }) {
  const prevJwtSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'lafzon-unit-test-jwt-secret-key-2026';

  const envPath = require.resolve('../../lib/env');
  const clientPath = require.resolve('../../lib/supabaseClient');
  const servicePath = require.resolve('../../lib/authService');

  const origEnv = require.cache[envPath];
  const origClient = require.cache[clientPath];
  const origService = require.cache[servicePath];

  require.cache[envPath] = {
    id: envPath,
    filename: envPath,
    loaded: true,
    exports: {
      getEnvConfig: () => envConfig || {
        supabaseUrl: 'https://demo.supabase.co',
        publishableKey: 'sb_publishable_demo',
        secretKey: 'sb_secret_never_leak'
      }
    }
  };

  require.cache[clientPath] = {
    id: clientPath,
    filename: clientPath,
    loaded: true,
    exports: {
      getSupabaseClient: () => publicClient,
      getSupabaseSecretClient: () => secretClient
    }
  };

  delete require.cache[servicePath];
  const authService = require('../../lib/authService');

  function restore() {
    if (origEnv) require.cache[envPath] = origEnv;
    else delete require.cache[envPath];
    if (origClient) require.cache[clientPath] = origClient;
    else delete require.cache[clientPath];
    if (origService) require.cache[servicePath] = origService;
    else delete require.cache[servicePath];
    if (prevJwtSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevJwtSecret;
  }

  return { authService, restore };
}

test('getPublicAuthConfig returns Google OAuth settings and never leaks secretKey', () => {
  const { authService, restore } = loadAuthServiceWithMocks({});
  try {
    const cfg = authService.getPublicAuthConfig();
    assert.equal(cfg.supabaseUrl, 'https://demo.supabase.co');
    assert.equal(cfg.publishableKey, 'sb_publishable_demo');
    assert.deepEqual(cfg.providers, ['google']);
    assert.equal(cfg.authorizeUrl, 'https://demo.supabase.co/auth/v1/authorize');
    assert.equal(JSON.stringify(cfg).includes('sb_secret_never_leak'), false);
  } finally {
    restore();
  }
});

test('verifyRequestAuth verifies both Lafzon HS256 JWTs and Supabase Auth JWTs', async () => {
  const mockPublic = {
    auth: {
      getUser: async (tok) => {
        if (tok.includes('good-supabase')) {
          return {
            data: {
              user: {
                id: 'sb-user-1',
                email: 'reader@gmail.com',
                user_metadata: { full_name: 'Aarav Sharma' },
                app_metadata: { provider: 'google' }
              }
            },
            error: null
          };
        }
        return { data: { user: null }, error: { message: 'invalid' } };
      }
    }
  };

  const { authService, restore } = loadAuthServiceWithMocks({ publicClient: mockPublic });
  try {
    // 1. Missing token -> 401
    await assert.rejects(() => authService.verifyRequestAuth({ headers: {} }), UnauthorizedError);

    // 2. Lafzon HS256 session JWT
    const signed = signSessionJwt({
      sub: 'u-42',
      email: 'poet@gmail.com',
      username: 'poet_42',
      pen_name: 'Poet 42',
      provider: 'google'
    });
    const lafzonAuth = await authService.verifyRequestAuth({
      headers: { authorization: `Bearer ${signed.token}` }
    });
    assert.equal(lafzonAuth.userId, 'u-42');
    assert.equal(lafzonAuth.tokenType, 'lafzon_jwt');

    // 3. Supabase JWT verified via supabase.auth.getUser
    const sbHeader = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const sbPayload = base64UrlEncode(JSON.stringify({
      iss: 'https://demo.supabase.co/auth/v1',
      sub: 'sb-user-1',
      exp: Math.floor(Date.now() / 1000) + 600
    }));
    const sbToken = `${sbHeader}.${sbPayload}.good-supabase-sig`;
    const sbAuth = await authService.verifyRequestAuth({
      headers: { authorization: `Bearer ${sbToken}` }
    });
    assert.equal(sbAuth.userId, 'sb-user-1');
    assert.equal(sbAuth.tokenType, 'supabase_jwt');
    assert.equal(sbAuth.provider, 'google');

    // 4. Revoked Supabase JWT -> 401
    const badSbToken = `${sbHeader}.${sbPayload}.revoked-sig`;
    await assert.rejects(
      () => authService.verifyRequestAuth({ headers: { authorization: `Bearer ${badSbToken}` } }),
      UnauthorizedError
    );
  } finally {
    restore();
  }
});

test('bootstrapWriterProfile provisions new Google writer profile with collision-safe username', async () => {
  let profileSelectCount = 0;
  let insertedRow = null;

  const mockSecret = {
    from: () => {
      const chain = {
        select: () => chain,
        eq: () => chain,
        ilike: () => chain,
        insert: (row) => {
          insertedRow = row;
          return chain;
        },
        maybeSingle: () => {
          profileSelectCount += 1;
          // 1st call: user doesn't have profile yet; 2nd call: base username is already taken
          if (profileSelectCount === 1) return Promise.resolve({ data: null, error: null });
          return Promise.resolve({ data: { id: 'other-user' }, error: null });
        },
        single: () => Promise.resolve({ data: { ...insertedRow, created_at: '2026-12-19T00:00:00Z' }, error: null })
      };
      return chain;
    }
  };

  const { authService, restore } = loadAuthServiceWithMocks({ secretClient: mockSecret });
  try {
    const created = await authService.bootstrapWriterProfile({
      id: 'new-google-uuid',
      email: 'kabir.das@gmail.com',
      user_metadata: {
        full_name: 'Kabir Das',
        picture: 'https://lh3.googleusercontent.com/kabir.jpg'
      }
    });

    assert.equal(created.id, 'new-google-uuid');
    assert.equal(created.pen_name, 'Kabir Das');
    assert.equal(created.avatar_url, 'https://lh3.googleusercontent.com/kabir.jpg');
    assert.ok(created.username.startsWith('kabir_das_'));
  } finally {
    restore();
  }
});

test('exchangeOAuthForSession exchanges Google PKCE code for signed Lafzon JWT + profile', async () => {
  const mockSecret = {
    from: () => createChain({
      data: {
        id: 'g-user-1',
        username: 'meera_bai',
        pen_name: 'Meera Bai',
        bio: 'Devotional poet',
        avatar_url: 'https://lh3.googleusercontent.com/meera.jpg',
        is_verified: false
      },
      error: null
    })
  };

  const { authService, restore } = loadAuthServiceWithMocks({ secretClient: mockSecret });
  try {
    const fakeFetch = async (url, init) => {
      assert.ok(url.includes('/auth/v1/token?grant_type=pkce'));
      const parsedBody = JSON.parse(init.body);
      assert.equal(parsedBody.auth_code, 'google-code-123');
      assert.equal(parsedBody.code_verifier, 'pkce-verifier-xyz');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          refresh_token: 'sb-refresh-token',
          user: {
            id: 'g-user-1',
            email: 'meera@gmail.com',
            app_metadata: { provider: 'google' },
            user_metadata: { full_name: 'Meera Bai' }
          }
        })
      };
    };

    const session = await authService.exchangeOAuthForSession(
      { code: 'google-code-123', codeVerifier: 'pkce-verifier-xyz' },
      fakeFetch
    );

    assert.equal(session.tokenType, 'Bearer');
    assert.ok(session.token.split('.').length === 3);
    assert.equal(session.user.provider, 'google');
    assert.equal(session.profile.username, 'meera_bai');

    // Missing verifier throws 400
    await assert.rejects(
      () => authService.exchangeOAuthForSession({ code: 'only-code' }, fakeFetch),
      ValidationError
    );
    // Missing both code and token throws 400
    await assert.rejects(
      () => authService.exchangeOAuthForSession({}, fakeFetch),
      ValidationError
    );
  } finally {
    restore();
  }
});

test('getWriterSessionSummary and updateWriterProfile validate inputs and return synced profile', async () => {
  const mockPublic = {
    from: (table) => {
      if (table === 'profiles') {
        return createChain({
          data: { id: 'u-1', username: 'gulzar', pen_name: 'Gulzar', bio: 'Poet', avatar_url: null, is_verified: true },
          error: null
        });
      }
      return createChain({ data: null, count: 4, error: null });
    }
  };
  const mockSecret = {
    from: () => createChain({
      data: { id: 'u-1', username: 'gulzar', pen_name: 'Gulzar Saab', bio: 'Updated bio', avatar_url: null, is_verified: true },
      error: null
    })
  };

  const { authService, restore } = loadAuthServiceWithMocks({ publicClient: mockPublic, secretClient: mockSecret });
  try {
    const summary = await authService.getWriterSessionSummary('u-1', { email: 'g@lafzon.in', provider: 'google' });
    assert.equal(summary.profile.username, 'gulzar');
    assert.equal(summary.stats.worksCount, 4);
    assert.equal(summary.stats.wahsGivenCount, 4);

    const updated = await authService.updateWriterProfile('u-1', { pen_name: 'Gulzar Saab', bio: 'Updated bio' });
    assert.equal(updated.profile.pen_name, 'Gulzar Saab');

    await assert.rejects(() => authService.updateWriterProfile('u-1', { pen_name: 'A' }), ValidationError);
    await assert.rejects(() => authService.updateWriterProfile('u-1', { bio: 'x'.repeat(300) }), ValidationError);
    await assert.rejects(() => authService.updateWriterProfile('u-1', {}), ValidationError);
  } finally {
    restore();
  }

  const missing = loadAuthServiceWithMocks({
    publicClient: { from: () => createChain({ data: null, error: null }) }
  });
  try {
    await assert.rejects(() => missing.authService.getWriterSessionSummary('missing'), NotFoundError);
  } finally {
    missing.restore();
  }
});
