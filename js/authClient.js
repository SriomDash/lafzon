/**
 * lafzon — Google OAuth 2.0 (PKCE) & JWT Session Client (Browser + Node CommonJS)
 * Zero external CDN dependencies (works cleanly under Brave Shields & strict privacy browsers).
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LAFZON_AUTH = factory();
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var STORAGE_TOKEN_KEY = 'lafzon:auth:jwt:v1';
  var STORAGE_USER_KEY = 'lafzon:auth:session:v1';
  var STORAGE_PKCE_KEY = 'lafzon:auth:pkce_verifier:v1';

  function toBase64Url(bytes) {
    var bin = '';
    for (var i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    var b64 = typeof btoa === 'function'
      ? btoa(bin)
      : Buffer.from(bytes).toString('base64');
    return b64.replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  }

  /**
   * Generates a cryptographic PKCE code_verifier and SHA-256 code_challenge (S256).
   */
  function generatePkcePair(cryptoApi) {
    var c = cryptoApi || (typeof crypto !== 'undefined' ? crypto : null);
    if (!c || !c.getRandomValues || !c.subtle) {
      return Promise.reject(new Error('Web Crypto API is required for PKCE OAuth.'));
    }
    var rand = new Uint8Array(32);
    c.getRandomValues(rand);
    var verifier = toBase64Url(rand);
    var encoded = new TextEncoder().encode(verifier);
    return c.subtle.digest('SHA-256', encoded).then(function (digest) {
      return {
        codeVerifier: verifier,
        codeChallenge: toBase64Url(new Uint8Array(digest))
      };
    });
  }

  /**
   * Constructs the official Supabase Google OAuth 2.0 PKCE authorize URL.
   */
  function buildGoogleOAuthUrl(options) {
    var opts = options || {};
    var base = String(opts.supabaseUrl || '').replace(/\/+$/g, '');
    if (!base) throw new Error('Missing supabaseUrl for Google OAuth.');

    var params = new URLSearchParams({
      provider: 'google',
      redirect_to: opts.redirectTo || 'https://lafzon.in/diwan',
      code_challenge: opts.codeChallenge || '',
      code_challenge_method: 'S256'
    });
    return base + '/auth/v1/authorize?' + params.toString();
  }

  /**
   * Parses OAuth callback params from either PKCE (?code=) or implicit (#access_token=).
   */
  function parseOAuthCallbackFromLocation(searchStr, hashStr) {
    var searchParams = new URLSearchParams(String(searchStr || '').replace(/^\?/, ''));
    var hashParams = new URLSearchParams(String(hashStr || '').replace(/^#/, ''));

    var error = searchParams.get('error') || hashParams.get('error');
    var errorDesc = searchParams.get('error_description') || hashParams.get('error_description') || '';
    if (error) {
      return { kind: 'error', error: error, errorDescription: errorDesc };
    }

    var code = searchParams.get('code');
    if (code) {
      return { kind: 'pkce', code: code.trim() };
    }

    var accessToken = hashParams.get('access_token');
    if (accessToken) {
      return {
        kind: 'implicit',
        accessToken: accessToken.trim(),
        refreshToken: (hashParams.get('refresh_token') || '').trim()
      };
    }

    return null;
  }

  function readStorage(storage, key) {
    try {
      return storage ? storage.getItem(key) : null;
    } catch (_e) {
      return null;
    }
  }

  function writeStorage(storage, key, val) {
    try {
      if (storage) storage.setItem(key, val);
    } catch (_e) {}
  }

  function removeStorage(storage, key) {
    try {
      if (storage) storage.removeItem(key);
    } catch (_e) {}
  }

  function getStoredToken(storage) {
    var st = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    return readStorage(st, STORAGE_TOKEN_KEY) || '';
  }

  function getStoredSession(storage) {
    var st = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    var raw = readStorage(st, STORAGE_USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch (_e) {
      return null;
    }
  }

  function persistSession(session, storage) {
    var st = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!session) return;
    if (session.token) {
      writeStorage(st, STORAGE_TOKEN_KEY, session.token);
    }
    writeStorage(st, STORAGE_USER_KEY, JSON.stringify({
      user: session.user || null,
      profile: session.profile || null,
      stats: session.stats || null,
      expiresAt: session.expiresAt || null
    }));
  }

  function clearStoredSession(storage) {
    var st = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    removeStorage(st, STORAGE_TOKEN_KEY);
    removeStorage(st, STORAGE_USER_KEY);
  }

  function getAuthHeaders(storage) {
    var token = getStoredToken(storage);
    return token ? { Authorization: 'Bearer ' + token } : {};
  }

  /**
   * Initiates Google OAuth 2.0 PKCE login via /api/auth/config -> Google consent screen.
   */
  function startGoogleSignIn(options) {
    var opts = options || {};
    var fetchFn = opts.fetchFn || (typeof fetch === 'function' ? fetch : null);
    var sessionStore = opts.sessionStorage || (typeof sessionStorage !== 'undefined' ? sessionStorage : null);
    var loc = opts.locationObj || (typeof window !== 'undefined' ? window.location : null);
    var cryptoApi = opts.cryptoApi || (typeof crypto !== 'undefined' ? crypto : null);

    if (!fetchFn) {
      return Promise.reject(new Error('Fetch API is unavailable.'));
    }

    return fetchFn('/api/auth/config', { headers: { Accept: 'application/json' } })
      .then(function (resp) {
        if (!resp || !resp.ok) throw new Error('Auth service is not configured yet.');
        return resp.json();
      })
      .then(function (payload) {
        if (!payload || !payload.ok || !payload.data || !payload.data.supabaseUrl) {
          throw new Error('Invalid OAuth configuration received.');
        }
        return generatePkcePair(cryptoApi).then(function (pkce) {
          writeStorage(sessionStore, STORAGE_PKCE_KEY, pkce.codeVerifier);
          var cleanPath = loc && loc.pathname && loc.pathname !== '/' ? loc.pathname : '/diwan';
          var redirectTo = opts.redirectTo || ((loc && loc.origin ? loc.origin : 'https://lafzon.in') + cleanPath);
          var authUrl = buildGoogleOAuthUrl({
            supabaseUrl: payload.data.supabaseUrl,
            redirectTo: redirectTo,
            codeChallenge: pkce.codeChallenge
          });
          if (opts.onRedirect) {
            opts.onRedirect(authUrl);
          } else if (loc && typeof loc.assign === 'function') {
            loc.assign(authUrl);
          }
          return { authUrl: authUrl, codeChallenge: pkce.codeChallenge };
        });
      });
  }

  /**
   * Completes an incoming Google OAuth redirect (?code= or #access_token=) by exchanging
   * it on POST /api/auth/session for a signed Lafzon HS256 Session JWT + writer profile.
   */
  function completeOAuthCallback(options) {
    var opts = options || {};
    var fetchFn = opts.fetchFn || (typeof fetch === 'function' ? fetch : null);
    var localStore = opts.localStorage || (typeof localStorage !== 'undefined' ? localStorage : null);
    var sessionStore = opts.sessionStorage || (typeof sessionStorage !== 'undefined' ? sessionStorage : null);
    var parsed = parseOAuthCallbackFromLocation(opts.search, opts.hash);

    if (!parsed) {
      return Promise.resolve({ handled: false, session: null });
    }
    if (parsed.kind === 'error') {
      return Promise.resolve({
        handled: true,
        error: parsed.errorDescription || parsed.error || 'Google sign-in was cancelled.',
        session: null
      });
    }

    var bodyPayload = {};
    if (parsed.kind === 'pkce') {
      var verifier = readStorage(sessionStore, STORAGE_PKCE_KEY) || '';
      removeStorage(sessionStore, STORAGE_PKCE_KEY);
      if (!verifier) {
        return Promise.resolve({
          handled: true,
          error: 'Sign-in session expired before completion. Please try signing in again.',
          session: null
        });
      }
      bodyPayload = { code: parsed.code, codeVerifier: verifier };
    } else if (parsed.kind === 'implicit') {
      bodyPayload = { accessToken: parsed.accessToken, refreshToken: parsed.refreshToken };
    }

    return fetchFn('/api/auth/session', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      credentials: 'same-origin',
      body: JSON.stringify(bodyPayload)
    })
      .then(function (resp) {
        return resp.json().then(function (payload) {
          if (!resp.ok || !payload || !payload.ok || !payload.data) {
            var msg = (payload && payload.error && payload.error.message) || 'Could not complete Google sign-in.';
            throw new Error(msg);
          }
          persistSession(payload.data, localStore);
          return { handled: true, session: payload.data, error: null };
        });
      })
      .catch(function (err) {
        return {
          handled: true,
          session: null,
          error: (err && err.message) || 'Google sign-in failed.'
        };
      });
  }

  /**
   * Fetches the authenticated writer's live profile & stats from GET /api/auth/me using JWT.
   */
  function fetchCurrentSession(options) {
    var opts = options || {};
    var fetchFn = opts.fetchFn || (typeof fetch === 'function' ? fetch : null);
    var localStore = opts.localStorage || (typeof localStorage !== 'undefined' ? localStorage : null);
    var token = getStoredToken(localStore);

    if (!fetchFn) {
      return Promise.resolve({ authenticated: false, session: null });
    }

    var headers = { Accept: 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;

    return fetchFn('/api/auth/me', {
      method: 'GET',
      headers: headers,
      credentials: 'same-origin'
    })
      .then(function (resp) {
        if (resp.status === 401) {
          clearStoredSession(localStore);
          return { authenticated: false, session: null };
        }
        if (!resp.ok) {
          return { authenticated: Boolean(token), session: getStoredSession(localStore) };
        }
        return resp.json().then(function (payload) {
          if (!payload || !payload.ok || !payload.data) {
            return { authenticated: false, session: null };
          }
          var next = {
            token: token,
            user: payload.data.user,
            profile: payload.data.profile,
            stats: payload.data.stats
          };
          persistSession(next, localStore);
          return { authenticated: true, session: next };
        });
      })
      .catch(function () {
        var cached = getStoredSession(localStore);
        return { authenticated: Boolean(token && cached), session: cached };
      });
  }

  /**
   * Updates the signed-in writer's pen_name and bio via JWT-protected PATCH /api/auth/profile.
   */
  function updateProfile(options) {
    var opts = options || {};
    var fetchFn = opts.fetchFn || (typeof fetch === 'function' ? fetch : null);
    var localStore = opts.localStorage || (typeof localStorage !== 'undefined' ? localStorage : null);
    var token = getStoredToken(localStore);

    var headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json'
    };
    if (token) headers.Authorization = 'Bearer ' + token;

    return fetchFn('/api/auth/profile', {
      method: 'PATCH',
      headers: headers,
      credentials: 'same-origin',
      body: JSON.stringify({
        pen_name: opts.pen_name,
        bio: opts.bio
      })
    })
      .then(function (resp) {
        return resp.json().then(function (payload) {
          if (!resp.ok || !payload || !payload.ok || !payload.data) {
            var msg = (payload && payload.error && payload.error.message) || 'Profile update failed.';
            throw new Error(msg);
          }
          var existing = getStoredSession(localStore) || {};
          existing.profile = payload.data.profile;
          existing.token = token;
          persistSession(existing, localStore);
          return payload.data.profile;
        });
      });
  }

  /**
   * Signs out by clearing local JWT state and calling POST /api/auth/logout to expire HttpOnly cookie.
   */
  function signOut(options) {
    var opts = options || {};
    var fetchFn = opts.fetchFn || (typeof fetch === 'function' ? fetch : null);
    var localStore = opts.localStorage || (typeof localStorage !== 'undefined' ? localStorage : null);
    clearStoredSession(localStore);

    if (!fetchFn) {
      return Promise.resolve({ signedOut: true });
    }

    return fetchFn('/api/auth/logout', {
      method: 'POST',
      headers: { Accept: 'application/json' },
      credentials: 'same-origin'
    })
      .then(function () { return { signedOut: true }; })
      .catch(function () { return { signedOut: true }; });
  }

  return {
    STORAGE_TOKEN_KEY: STORAGE_TOKEN_KEY,
    STORAGE_USER_KEY: STORAGE_USER_KEY,
    STORAGE_PKCE_KEY: STORAGE_PKCE_KEY,
    generatePkcePair: generatePkcePair,
    buildGoogleOAuthUrl: buildGoogleOAuthUrl,
    parseOAuthCallbackFromLocation: parseOAuthCallbackFromLocation,
    getStoredToken: getStoredToken,
    getStoredSession: getStoredSession,
    persistSession: persistSession,
    clearStoredSession: clearStoredSession,
    getAuthHeaders: getAuthHeaders,
    startGoogleSignIn: startGoogleSignIn,
    completeOAuthCallback: completeOAuthCallback,
    fetchCurrentSession: fetchCurrentSession,
    updateProfile: updateProfile,
    signOut: signOut
  };
});
