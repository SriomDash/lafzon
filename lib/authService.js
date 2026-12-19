'use strict';

const crypto = require('crypto');
const { getEnvConfig } = require('./env');
const { getSupabaseClient, getSupabaseSecretClient } = require('./supabaseClient');
const {
  ValidationError,
  UnauthorizedError,
  NotFoundError,
  DatabaseError
} = require('./errors');
const {
  JWT_ISSUER,
  signSessionJwt,
  decodeJwtUnverified,
  verifySessionJwt,
  extractBearerToken
} = require('./jwt');

/**
 * Modular Authentication & Writer Profile Service for lafzon.
 * Supports:
 *  - Google OAuth 2.0 (PKCE code exchange + implicit access_token exchange) via Supabase Auth
 *  - Dual JWT verification: stateless Lafzon HS256 session JWTs AND Supabase Auth JWTs
 *  - Automatic 3NF `profiles` provisioning for newly signed-in Google writers
 */
const DEFAULT_SESSION_TTL_SECONDS = 3600;

/**
 * Returns safe public OAuth configuration for browser clients.
 * Strictly omits secretKey and any server-only credentials.
 */
function getPublicAuthConfig() {
  const { supabaseUrl, publishableKey } = getEnvConfig();
  const baseUrl = supabaseUrl.replace(/\/+$/g, '');
  return {
    supabaseUrl: baseUrl,
    publishableKey,
    providers: ['google'],
    authorizeUrl: `${baseUrl}/auth/v1/authorize`
  };
}

/**
 * Builds a clean, lowercase, underscore-safe username candidate from a Google profile.
 */
function buildUsernameCandidate(rawName, email) {
  const emailPrefix = typeof email === 'string' && email.includes('@')
    ? email.split('@')[0]
    : '';
  const source = String(rawName || emailPrefix || 'writer')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 22);

  return source.length >= 3 ? source : `writer_${crypto.randomBytes(3).toString('hex')}`;
}

/**
 * Verifies an incoming HTTP request via Authorization: Bearer <jwt> or HttpOnly session cookie.
 * Supports both Lafzon-signed HS256 session JWTs and Supabase-issued Auth JWTs.
 */
async function verifyRequestAuth(req) {
  const token = extractBearerToken(req);
  if (!token) {
    throw new UnauthorizedError('Missing authentication token.');
  }

  const decoded = decodeJwtUnverified(token);

  // Fast stateless verification for Lafzon-issued HS256 session JWTs
  if (decoded.payload.iss === JWT_ISSUER) {
    const claims = verifySessionJwt(token);
    return {
      userId: claims.sub,
      email: claims.email || '',
      username: claims.username || '',
      pen_name: claims.pen_name || '',
      provider: claims.provider || 'google',
      tokenType: 'lafzon_jwt',
      claims
    };
  }

  // Verify Supabase-issued Auth JWT directly against Supabase Auth
  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof decoded.payload.exp === 'number' && decoded.payload.exp <= nowSec) {
    throw new UnauthorizedError('Authentication token has expired.');
  }

  const supabase = getSupabaseClient();
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data || !data.user || !data.user.id) {
    throw new UnauthorizedError('Invalid or revoked authentication token.');
  }

  const user = data.user;
  return {
    userId: user.id,
    email: user.email || '',
    username: '',
    pen_name: (user.user_metadata && (user.user_metadata.full_name || user.user_metadata.name)) || '',
    provider: (user.app_metadata && user.app_metadata.provider) || 'google',
    tokenType: 'supabase_jwt',
    claims: decoded.payload
  };
}

/**
 * Ensures every authenticated Google OAuth user has a 3NF row in `profiles`.
 * Returns the existing profile or creates a collision-free new writer profile.
 */
async function bootstrapWriterProfile(authUser) {
  if (!authUser || !authUser.id) {
    throw new UnauthorizedError('Authenticated user payload is incomplete.');
  }

  try {
    const adminClient = getSupabaseSecretClient();
    const existingRes = await adminClient
      .from('profiles')
      .select('id, username, pen_name, bio, avatar_url, is_verified, created_at')
      .eq('id', authUser.id)
      .maybeSingle();

    if (existingRes.error) {
      throw new DatabaseError('Failed to look up writer profile.');
    }

    const meta = authUser.user_metadata || {};
    const googleAvatar = meta.avatar_url || meta.picture || null;

    if (existingRes.data) {
      // Backfill Google avatar once if profile has no avatar_url yet
      if (!existingRes.data.avatar_url && googleAvatar) {
        const updateRes = await adminClient
          .from('profiles')
          .update({ avatar_url: googleAvatar })
          .eq('id', authUser.id)
          .select('id, username, pen_name, bio, avatar_url, is_verified, created_at')
          .maybeSingle();
        if (!updateRes.error && updateRes.data) {
          return updateRes.data;
        }
      }
      return existingRes.data;
    }

    const rawName = String(meta.full_name || meta.name || '').trim();
    const penName = (rawName || (authUser.email ? authUser.email.split('@')[0] : 'Independent Writer')).slice(0, 48);
    const baseUsername = buildUsernameCandidate(rawName, authUser.email);

    // Try base username first, then collision-safe random suffix
    let username = baseUsername;
    const takenRes = await adminClient
      .from('profiles')
      .select('id')
      .ilike('username', baseUsername)
      .maybeSingle();

    if (!takenRes.error && takenRes.data) {
      username = `${baseUsername.slice(0, 24)}_${crypto.randomBytes(2).toString('hex')}`;
    }

    const insertRes = await adminClient
      .from('profiles')
      .insert({
        id: authUser.id,
        username,
        pen_name: penName,
        bio: '',
        avatar_url: googleAvatar,
        is_verified: false
      })
      .select('id, username, pen_name, bio, avatar_url, is_verified, created_at')
      .single();

    if (insertRes.error || !insertRes.data) {
      throw new DatabaseError('Failed to initialize writer profile.');
    }

    return insertRes.data;
  } catch (err) {
    if (err instanceof DatabaseError || err instanceof UnauthorizedError) throw err;
    throw new DatabaseError('Unexpected error while provisioning writer profile.');
  }
}

/**
 * Exchanges a Google OAuth PKCE code (or verified Supabase access token) for a
 * signed Lafzon HS256 Session JWT + synced writer profile.
 */
async function exchangeOAuthForSession({ code = '', codeVerifier = '', accessToken = '', refreshToken = '' } = {}, fetchFn = fetch) {
  const trimmedCode = String(code || '').trim();
  const trimmedVerifier = String(codeVerifier || '').trim();
  const trimmedAccess = String(accessToken || '').trim();
  let resolvedRefresh = String(refreshToken || '').trim();
  let authUser = null;

  if (trimmedCode) {
    if (!trimmedVerifier) {
      throw new ValidationError('Missing "codeVerifier" for OAuth PKCE code exchange.');
    }
    const { supabaseUrl, publishableKey } = getEnvConfig();
    const tokenEndpoint = `${supabaseUrl.replace(/\/+$/g, '')}/auth/v1/token?grant_type=pkce`;

    let resp;
    try {
      resp = await fetchFn(tokenEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: publishableKey
        },
        body: JSON.stringify({
          auth_code: trimmedCode,
          code_verifier: trimmedVerifier
        })
      });
    } catch (_err) {
      throw new DatabaseError('Unable to reach Supabase OAuth token service.');
    }

    const body = await resp.json().catch(() => null);
    if (!resp.ok || !body || !body.user || !body.user.id) {
      throw new UnauthorizedError('Google OAuth code exchange failed or expired. Please try signing in again.');
    }
    authUser = body.user;
    if (body.refresh_token) resolvedRefresh = body.refresh_token;
  } else if (trimmedAccess) {
    // Validate structural integrity before asking Supabase Auth to verify the token
    decodeJwtUnverified(trimmedAccess);
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.getUser(trimmedAccess);
    if (error || !data || !data.user || !data.user.id) {
      throw new UnauthorizedError('Invalid or expired Google OAuth access token.');
    }
    authUser = data.user;
  } else {
    throw new ValidationError('Provide either OAuth "code" + "codeVerifier" or a valid "accessToken".');
  }

  const profile = await bootstrapWriterProfile(authUser);
  const provider = (authUser.app_metadata && authUser.app_metadata.provider) || 'google';
  const signed = signSessionJwt(
    {
      sub: authUser.id,
      email: authUser.email || '',
      username: profile.username,
      pen_name: profile.pen_name,
      provider
    },
    { expiresInSeconds: DEFAULT_SESSION_TTL_SECONDS }
  );

  return {
    token: signed.token,
    tokenType: 'Bearer',
    expiresIn: signed.expiresIn,
    expiresAt: signed.expiresAt,
    refreshToken: resolvedRefresh || null,
    user: {
      id: authUser.id,
      email: authUser.email || '',
      provider
    },
    profile
  };
}

/**
 * Fetches the signed-in writer's profile and synced stats (works count + wahs given).
 */
async function getWriterSessionSummary(userId, authMeta = {}) {
  if (!userId) {
    throw new UnauthorizedError('Authentication required.');
  }

  try {
    const supabase = getSupabaseClient();
    const [profileRes, worksCountRes, wahsCountRes] = await Promise.all([
      supabase
        .from('profiles')
        .select('id, username, pen_name, bio, avatar_url, is_verified, created_at')
        .eq('id', userId)
        .maybeSingle(),
      supabase
        .from('v_works_feed')
        .select('id', { count: 'exact', head: true })
        .eq('author_id', userId),
      supabase
        .from('work_wahs')
        .select('work_id', { count: 'exact', head: true })
        .eq('user_id', userId)
    ]);

    if (profileRes.error) {
      throw new DatabaseError('Failed to fetch writer profile.');
    }
    if (!profileRes.data) {
      throw new NotFoundError('Writer profile not found.');
    }

    return {
      user: {
        id: userId,
        email: authMeta.email || '',
        provider: authMeta.provider || 'google'
      },
      profile: profileRes.data,
      stats: {
        worksCount: typeof worksCountRes.count === 'number' ? worksCountRes.count : 0,
        wahsGivenCount: typeof wahsCountRes.count === 'number' ? wahsCountRes.count : 0
      }
    };
  } catch (err) {
    if (err instanceof DatabaseError || err instanceof NotFoundError || err instanceof UnauthorizedError) {
      throw err;
    }
    throw new DatabaseError('Unexpected error while loading writer session.');
  }
}

/**
 * Updates the authenticated writer's pen_name and/or bio in `profiles`.
 */
async function updateWriterProfile(userId, { pen_name: rawPenName, bio: rawBio } = {}) {
  if (!userId) {
    throw new UnauthorizedError('Authentication required.');
  }

  const updates = {};

  if (rawPenName !== undefined) {
    const penName = String(rawPenName).trim();
    if (penName.length < 2 || penName.length > 48) {
      throw new ValidationError('Pen name must be between 2 and 48 characters.');
    }
    updates.pen_name = penName;
  }

  if (rawBio !== undefined) {
    const bio = String(rawBio).trim();
    if (bio.length > 280) {
      throw new ValidationError('Bio cannot exceed 280 characters.');
    }
    updates.bio = bio;
  }

  if (Object.keys(updates).length === 0) {
    throw new ValidationError('Provide at least one profile field ("pen_name" or "bio") to update.');
  }

  try {
    const adminClient = getSupabaseSecretClient();
    const { data, error } = await adminClient
      .from('profiles')
      .update(updates)
      .eq('id', userId)
      .select('id, username, pen_name, bio, avatar_url, is_verified, created_at')
      .maybeSingle();

    if (error) {
      throw new DatabaseError('Failed to update writer profile.');
    }
    if (!data) {
      throw new NotFoundError('Writer profile not found.');
    }

    return { profile: data };
  } catch (err) {
    if (err instanceof ValidationError || err instanceof DatabaseError || err instanceof NotFoundError) {
      throw err;
    }
    throw new DatabaseError('Unexpected error while updating writer profile.');
  }
}

module.exports = {
  DEFAULT_SESSION_TTL_SECONDS,
  getPublicAuthConfig,
  buildUsernameCandidate,
  verifyRequestAuth,
  bootstrapWriterProfile,
  exchangeOAuthForSession,
  getWriterSessionSummary,
  updateWriterProfile
};
