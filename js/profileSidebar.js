/**
 * lafzon — Standalone Left Sliding Profile Studio Sidebar Component
 * Dual-environment module (Browser `window.LAFZON_SIDEBAR` + Node CommonJS).
 * Uses SOLID API endpoints under /api/profile/*:
 *  - GET    /api/profile/check-username?username=...
 *  - PATCH  /api/profile/identity
 *  - POST   /api/profile/avatar
 *  - GET    /api/profile/works
 *  - GET/POST/DELETE /api/profile/saved
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LAFZON_SIDEBAR = factory();
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var AUTH_TOKEN_KEY = 'lafzon:auth:jwt:v1';
  var AUTH_SESSION_KEY = 'lafzon:auth:session:v1';
  var POSTS_STORAGE_KEY = 'lafzon:posts:v3';

  function getAuthToken(storage) {
    try {
      var st = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      return (st && st.getItem(AUTH_TOKEN_KEY)) || '';
    } catch (_e) {
      return '';
    }
  }

  function getStoredSession(storage) {
    try {
      var st = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      var raw = st && st.getItem(AUTH_SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_e) {
      return null;
    }
  }

  function saveStoredSession(session, storage) {
    try {
      var st = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      if (!st || !session) return;
      if (session.token) st.setItem(AUTH_TOKEN_KEY, session.token);
      st.setItem(AUTH_SESSION_KEY, JSON.stringify({
        user: session.user || null,
        profile: session.profile || null,
        stats: session.stats || null,
        expiresAt: session.expiresAt || null
      }));
    } catch (_e) {}
  }

  function buildHeaders(includeJson, storage) {
    var headers = { Accept: 'application/json' };
    if (includeJson) headers['Content-Type'] = 'application/json';
    var token = getAuthToken(storage);
    if (token) headers.Authorization = 'Bearer ' + token;
    return headers;
  }

  /**
   * Pure API helper factory (DIP) — allows easy unit testing with fake fetch/storage.
   */
  function createSidebarApiClient(deps) {
    var opts = deps || {};
    var fetchFn = opts.fetchFn || (typeof fetch === 'function' ? fetch : null);
    var storage = opts.storage || null;

    function request(url, method, body) {
      if (!fetchFn) return Promise.reject(new Error('Fetch API is unavailable.'));
      var init = {
        method: method || 'GET',
        headers: buildHeaders(body !== undefined, storage),
        credentials: 'same-origin'
      };
      if (body !== undefined) init.body = JSON.stringify(body);

      return fetchFn(url, init).then(function (resp) {
        return resp.json().then(function (payload) {
          if (!resp.ok || !payload || !payload.ok) {
            var msg = (payload && payload.error && payload.error.message) || ('Request failed (' + resp.status + ').');
            var err = new Error(msg);
            err.status = resp.status;
            err.code = payload && payload.error && payload.error.code;
            throw err;
          }
          return payload.data;
        });
      });
    }

    return {
      checkUsername: function (username) {
        return request('/api/profile/check-username?username=' + encodeURIComponent(String(username || '').trim()), 'GET');
      },
      updateIdentity: function (payload) {
        return request('/api/profile/identity', 'PATCH', payload).then(function (data) {
          if (data && data.profile) {
            var existing = getStoredSession(storage) || {};
            saveStoredSession({
              token: data.token || getAuthToken(storage),
              user: existing.user || null,
              profile: data.profile,
              stats: existing.stats || null,
              expiresAt: data.expiresAt || existing.expiresAt || null
            }, storage);
          }
          return data;
        });
      },
      uploadAvatar: function (dataUrl) {
        return request('/api/profile/avatar', 'POST', { dataUrl: dataUrl }).then(function (data) {
          if (data && data.profile) {
            var existing = getStoredSession(storage) || {};
            saveStoredSession({
              token: getAuthToken(storage),
              user: existing.user || null,
              profile: data.profile,
              stats: existing.stats || null,
              expiresAt: existing.expiresAt || null
            }, storage);
          }
          return data;
        });
      },
      getPublishedWorks: function () {
        return request('/api/profile/works?limit=50', 'GET');
      },
      publishWork: function (payload) {
        return request('/api/profile/works', 'POST', payload);
      },
      deleteWork: function (workId) {
        return request('/api/profile/works?id=' + encodeURIComponent(workId), 'DELETE');
      },
      getSavedWorks: function () {
        return request('/api/profile/saved?limit=50', 'GET');
      },
      saveWork: function (workId) {
        return request('/api/profile/saved', 'POST', { workId: workId });
      },
      removeSavedWork: function (workId) {
        return request('/api/profile/saved?workId=' + encodeURIComponent(workId), 'DELETE');
      }
    };
  }

  /**
   * Resizes a chosen image file in-browser (256x256 square crop) to a crisp, lightweight
   * WebP/JPEG data URL so uploads are fast and work cleanly even without a CDN bucket.
   */
  function compressImageFileToDataUrl(file, maxSize) {
    var size = maxSize || 256;
    return new Promise(function (resolve, reject) {
      if (!file || !file.type || !/^image\/(jpeg|png|webp|gif)$/i.test(file.type)) {
        reject(new Error('Please choose a JPEG, PNG, WebP, or GIF image.'));
        return;
      }
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('Could not read the selected image.')); };
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error('Selected file is not a valid image.')); };
        img.onload = function () {
          var canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          var ctx = canvas.getContext('2d');
          var minSide = Math.min(img.width, img.height);
          var sx = Math.max(0, (img.width - minSide) / 2);
          var sy = Math.max(0, (img.height - minSide) / 2);
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          var webp = '';
          try { webp = canvas.toDataURL('image/webp', 0.84); } catch (_e) {}
          if (webp && webp.indexOf('data:image/webp') === 0) {
            resolve(webp);
          } else {
            resolve(canvas.toDataURL('image/jpeg', 0.84));
          }
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  function formatFormLabel(formCode) {
    if (formCode === 'ghazal') return 'Ghazal';
    if (formCode === 'nazm') return 'Nazm';
    return 'Shayari';
  }

  function buildWorkHref(item) {
    if (item && item.share_path) return encodeURI(item.share_path);
    if (item && item.id) return 'diwan.html?post=' + encodeURIComponent(item.id);
    return 'diwan.html';
  }

  function buildMyPoetPageHref(profile) {
    if (profile && profile.username) {
      return 'diwan.html?writer=' + encodeURIComponent(profile.username);
    }
    if (profile && profile.pen_name) {
      return 'diwan.html?writer=' + encodeURIComponent(profile.pen_name);
    }
    return 'diwan.html';
  }

  function makeWorkSignature(formCode, title, body) {
    return [
      String(formCode || 'shayari').trim().toLowerCase(),
      String(title || '').trim().toLowerCase(),
      String(body || '').replace(/\r\n/g, '\n').trim()
    ].join('||');
  }

  function mergePublishedWithLocalOwned(remoteItems, localPosts, profile) {
    var result = Array.isArray(remoteItems) ? remoteItems.slice() : [];
    var seenIds = {};
    var seenSigs = {};
    result.forEach(function (item) {
      if (!item) return;
      if (item.id) seenIds[item.id] = true;
      seenSigs[makeWorkSignature(item.form_code || item.form, item.title, item.body)] = true;
    });

    if (!Array.isArray(localPosts)) return result;

    localPosts.forEach(function (p) {
      if (!p || p.owned !== true) return;
      var formCode = p.form || 'shayari';
      var sig = makeWorkSignature(formCode, p.title, p.body);
      if ((p.id && seenIds[p.id]) || seenSigs[sig]) return;
      if (p.id) seenIds[p.id] = true;
      seenSigs[sig] = true;
      result.push({
        id: p.id,
        form_code: formCode,
        title: p.title || '',
        body: p.body || '',
        author_name: (profile && profile.pen_name) || p.author || 'You',
        author_username: (profile && profile.username) || '',
        wah_count: typeof p.wah === 'number' ? p.wah : 0,
        share_path: p.share_path || '',
        created_at: p.createdAt ? new Date(p.createdAt).toISOString() : new Date().toISOString(),
        isLocalPending: /^p-/.test(String(p.id || ''))
      });
    });

    return result;
  }

  function readLocalPosts(storage) {
    try {
      var st = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      var raw = st && st.getItem(POSTS_STORAGE_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_e) {
      return [];
    }
  }

  function saveLocalPosts(list, storage) {
    try {
      var st = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      if (!st) return;
      st.setItem(POSTS_STORAGE_KEY, JSON.stringify(list));
    } catch (_e) {}
  }

  /**
   * Mounts the Left Sliding Profile Studio Sidebar into the active document.
   * Intercepts the top-left profile button cleanly without altering unrelated app logic.
   */
  function mountProfileSidebar() {
    if (typeof document === 'undefined') return null;
    if (document.getElementById('lafzon-left-sidebar')) return null;

    var canUseApi = window.location.protocol === 'http:' || window.location.protocol === 'https:';
    var api = createSidebarApiClient();
    var authClient = window.LAFZON_AUTH || null;
    var activeTab = 'profile';
    var usernameTimer = null;
    var usernameReqSeq = 0;
    var usernameAvailable = true;
    var lastLoadedToken = '';
    var isEditingProfile = false;
    var isSyncingLocalWorks = false;

    document.body.classList.add('has-left-rail');

    // Build Always-Visible Left Sidebar Rail (desktop dock)
    var rail = document.createElement('nav');
    rail.className = 'ls-rail';
    rail.id = 'lafzon-left-rail';
    rail.setAttribute('aria-label', 'Writer sidebar navigation');
    rail.innerHTML = [
      '<button class="ls-rail-account" id="ls-rail-account" type="button" data-ls-rail="profile" title="Writer Profile Studio">',
      '  <span class="ls-rail-avatar" id="ls-rail-avatar" aria-hidden="true">',
      '    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">',
      '      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>',
      '      <circle cx="12" cy="7" r="4"></circle>',
      '    </svg>',
      '  </span>',
      '  <span class="ls-rail-status-dot" aria-hidden="true"></span>',
      '  <span class="ls-rail-label" id="ls-rail-account-label">Sign in</span>',
      '</button>',
      '<span class="ls-rail-divider" aria-hidden="true"></span>',
      '<div class="ls-rail-nav">',
      '  <button class="ls-rail-btn is-active" type="button" data-ls-rail="profile" title="Profile">',
      '    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">',
      '      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>',
      '      <circle cx="12" cy="7" r="4"></circle>',
      '    </svg>',
      '    <span class="ls-rail-label">Profile</span>',
      '  </button>',
      '  <button class="ls-rail-btn" type="button" data-ls-rail="published" title="Published works">',
      '    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">',
      '      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path>',
      '      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>',
      '    </svg>',
      '    <span class="ls-rail-badge" id="ls-rail-pub-badge" hidden>0</span>',
      '    <span class="ls-rail-label">Works</span>',
      '  </button>',
      '  <button class="ls-rail-btn" type="button" data-ls-rail="saved" title="Saved writings">',
      '    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">',
      '      <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>',
      '    </svg>',
      '    <span class="ls-rail-badge" id="ls-rail-saved-badge" hidden>0</span>',
      '    <span class="ls-rail-label">Saved</span>',
      '  </button>',
      '  <a class="ls-rail-btn" id="ls-rail-mypage" href="diwan.html" title="My Poet Page" hidden>',
      '    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">',
      '      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path>',
      '      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path>',
      '    </svg>',
      '    <span class="ls-rail-label">My Page</span>',
      '  </a>',
      '</div>',
      '<div class="ls-rail-bottom">',
      '  <button class="ls-rail-btn ls-rail-write" type="button" data-open-letterbox title="Inscribe a new verse">',
      '    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">',
      '      <path d="M12 19l7-7 3 3-7 7-3-3z"></path>',
      '      <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"></path>',
      '      <path d="M2 2l7.586 7.586"></path>',
      '    </svg>',
      '    <span class="ls-rail-label">Write</span>',
      '  </button>',
      '  <button class="ls-rail-btn ls-rail-expand" id="ls-rail-toggle" type="button" aria-expanded="false" aria-controls="lafzon-left-sidebar" title="Expand Writer Studio sidebar">',
      '    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">',
      '      <polyline points="13 17 18 12 13 7"></polyline>',
      '      <polyline points="6 17 11 12 6 7"></polyline>',
      '    </svg>',
      '    <span class="ls-rail-label">Open</span>',
      '  </button>',
      '</div>'
    ].join('\n');

    // Build Left Sliding Sidebar DOM
    var backdrop = document.createElement('div');
    backdrop.className = 'ls-backdrop';
    backdrop.id = 'ls-backdrop';
    backdrop.setAttribute('aria-hidden', 'true');

    var aside = document.createElement('aside');
    aside.className = 'ls-sidebar surface-velvet ornate-frame';
    aside.id = 'lafzon-left-sidebar';
    aside.setAttribute('aria-label', 'Writer Profile Studio');
    aside.setAttribute('aria-hidden', 'true');

    aside.innerHTML = [
      '<div class="ls-head">',
      '  <div class="ls-head-brand">',
      '    <span class="ls-kicker">Writer Studio</span>',
      '    <h2 class="ls-title">Your Folio</h2>',
      '  </div>',
      '  <button class="letterbox-close" id="ls-close-btn" type="button" aria-label="Close profile sidebar">✕</button>',
      '</div>',
      '<div class="ls-tabs" role="tablist" aria-label="Profile sections">',
      '  <button class="ls-tab is-active" type="button" role="tab" data-ls-tab="profile" aria-selected="true">Profile</button>',
      '  <button class="ls-tab" type="button" role="tab" data-ls-tab="published" aria-selected="false">Published <span class="ls-tab-count" id="ls-pub-count">0</span></button>',
      '  <button class="ls-tab" type="button" role="tab" data-ls-tab="saved" aria-selected="false">Saved <span class="ls-tab-count" id="ls-saved-count">0</span></button>',
      '</div>',
      '<div class="ls-body">',
      '  <section class="ls-panel" data-ls-panel="profile">',
      '    <div class="ls-guest-box" id="ls-guest-box">',
      '      <p class="ls-guest-copy">Sign in with Google to upload your portrait, claim a unique <strong>@username</strong>, and access your saved &amp; published writings.</p>',
      '      <button class="google-signin-btn" id="ls-google-btn" type="button">',
      '        <svg class="google-g-icon" viewBox="0 0 24 24" aria-hidden="true">',
      '          <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64z"/>',
      '          <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.29v3.1A12 12 0 0 0 12 24z"/>',
      '          <path fill="#FBBC05" d="M5.29 14.29A7.2 7.2 0 0 1 4.91 12c0-.79.14-1.56.38-2.29v-3.1H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.39l4-3.1z"/>',
      '          <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.59 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.61l4 3.1c.94-2.84 3.59-4.94 6.71-4.94z"/>',
      '        </svg>',
      '        <span>Continue with Google</span>',
      '      </button>',
      '    </div>',
      '    <div class="ls-auth-content" id="ls-auth-content" hidden>',
      '      <div class="ls-avatar-row">',
      '        <div class="ls-avatar-frame" id="ls-avatar-frame">L</div>',
      '        <div class="ls-avatar-actions">',
      '          <p class="ls-display-name" id="ls-display-name">Writer</p>',
      '          <p class="ls-handle" id="ls-handle">@writer</p>',
      '          <div class="ls-avatar-btn-row">',
      '            <label class="ls-upload-btn" for="ls-avatar-input">Upload photo</label>',
      '            <a class="ls-mypage-link" id="ls-mypage-link" href="diwan.html">View My Poet Page →</a>',
      '          </div>',
      '          <input class="sr-only" id="ls-avatar-input" type="file" accept="image/jpeg,image/png,image/webp,image/gif">',
      '        </div>',
      '      </div>',
      '      <p class="ls-status-msg" id="ls-avatar-status" role="status"></p>',
      '      <div class="ls-profile-view" id="ls-profile-view">',
      '        <p class="ls-bio-display" id="ls-bio-display"></p>',
      '        <p class="ls-status-msg" id="ls-profile-saved-msg" role="status"></p>',
      '        <button class="ls-edit-profile-btn" id="ls-edit-profile-btn" type="button">Edit Profile</button>',
      '      </div>',
      '      <form class="ls-form" id="ls-identity-form" novalidate hidden>',
      '        <label class="profile-field-label" for="ls-username-input">Unique Username</label>',
      '        <div class="ls-username-wrap">',
      '          <span class="ls-at-prefix">@</span>',
      '          <input class="profile-field-input ls-username-input" id="ls-username-input" type="text" maxlength="30" autocomplete="off" spellcheck="false" placeholder="your_handle">',
      '        </div>',
      '        <p class="ls-availability" id="ls-username-status" aria-live="polite"></p>',
      '        <label class="profile-field-label" for="ls-penname-input">Pen Name / Takhallus</label>',
      '        <input class="profile-field-input" id="ls-penname-input" type="text" maxlength="48" required>',
      '        <label class="profile-field-label" for="ls-bio-input">Short Bio</label>',
      '        <textarea class="profile-field-textarea" id="ls-bio-input" rows="3" maxlength="280" placeholder="A quiet line about your poetry…"></textarea>',
      '        <p class="ls-status-msg" id="ls-form-status" role="status"></p>',
      '        <div class="ls-form-actions">',
      '          <button class="btn-crimson ls-save-btn" id="ls-save-identity" type="submit">Save Changes</button>',
      '          <button class="profile-cancel-btn ls-cancel-edit-btn" id="ls-cancel-edit-btn" type="button">Cancel</button>',
      '        </div>',
      '      </form>',
      '      <div class="ls-footer-actions">',
      '        <button class="ls-write-btn" id="ls-write-btn" type="button" data-open-letterbox>Write a new verse</button>',
      '        <button class="profile-signout-btn" id="ls-signout-btn" type="button">Sign out</button>',
      '      </div>',
      '    </div>',
      '  </section>',
      '  <section class="ls-panel" data-ls-panel="published" hidden>',
      '    <p class="ls-list-note" id="ls-pub-note">Writings you have inscribed on lafzon.</p>',
      '    <div class="ls-list" id="ls-pub-list"></div>',
      '  </section>',
      '  <section class="ls-panel" data-ls-panel="saved" hidden>',
      '    <p class="ls-list-note" id="ls-saved-note">Verses you have saved or applauded.</p>',
      '    <div class="ls-list" id="ls-saved-list"></div>',
      '  </section>',
      '</div>'
    ].join('\n');

    document.body.appendChild(rail);
    document.body.appendChild(backdrop);
    document.body.appendChild(aside);

    var railAccountBtn = rail.querySelector('#ls-rail-account');
    var railAvatarEl = rail.querySelector('#ls-rail-avatar');
    var railAccountLabel = rail.querySelector('#ls-rail-account-label');
    var railPubBadge = rail.querySelector('#ls-rail-pub-badge');
    var railSavedBadge = rail.querySelector('#ls-rail-saved-badge');
    var railMyPageLink = rail.querySelector('#ls-rail-mypage');
    var railToggleBtn = rail.querySelector('#ls-rail-toggle');
    var railNavBtns = Array.prototype.slice.call(rail.querySelectorAll('[data-ls-rail]'));
    var existingTrigger = document.getElementById('open-profile-drawer');
    var defaultTriggerHtml = existingTrigger ? existingTrigger.innerHTML : '';

    var closeBtn = aside.querySelector('#ls-close-btn');
    var tabs = Array.prototype.slice.call(aside.querySelectorAll('.ls-tab'));
    var panels = Array.prototype.slice.call(aside.querySelectorAll('.ls-panel'));
    var guestBox = aside.querySelector('#ls-guest-box');
    var authContent = aside.querySelector('#ls-auth-content');
    var googleBtn = aside.querySelector('#ls-google-btn');
    var avatarFrame = aside.querySelector('#ls-avatar-frame');
    var avatarInput = aside.querySelector('#ls-avatar-input');
    var avatarStatus = aside.querySelector('#ls-avatar-status');
    var myPageLink = aside.querySelector('#ls-mypage-link');
    var displayNameEl = aside.querySelector('#ls-display-name');
    var handleEl = aside.querySelector('#ls-handle');
    var profileView = aside.querySelector('#ls-profile-view');
    var bioDisplayEl = aside.querySelector('#ls-bio-display');
    var profileSavedMsg = aside.querySelector('#ls-profile-saved-msg');
    var editProfileBtn = aside.querySelector('#ls-edit-profile-btn');
    var cancelEditBtn = aside.querySelector('#ls-cancel-edit-btn');
    var identityForm = aside.querySelector('#ls-identity-form');
    var usernameInput = aside.querySelector('#ls-username-input');
    var usernameStatus = aside.querySelector('#ls-username-status');
    var pennameInput = aside.querySelector('#ls-penname-input');
    var bioInput = aside.querySelector('#ls-bio-input');
    var formStatus = aside.querySelector('#ls-form-status');
    var saveBtn = aside.querySelector('#ls-save-identity');
    var signoutBtn = aside.querySelector('#ls-signout-btn');
    var writeBtn = aside.querySelector('#ls-write-btn');
    var pubList = aside.querySelector('#ls-pub-list');
    var pubCount = aside.querySelector('#ls-pub-count');
    var savedList = aside.querySelector('#ls-saved-list');
    var savedCount = aside.querySelector('#ls-saved-count');
    var savedNote = aside.querySelector('#ls-saved-note');

    function setStatus(el, text, kind) {
      if (!el) return;
      el.textContent = text || '';
      el.className = 'ls-status-msg' + (kind ? ' is-' + kind : '');
    }

    function renderAvatar(profile) {
      avatarFrame.innerHTML = '';
      var name = (profile && profile.pen_name) || 'L';
      if (profile && profile.avatar_url) {
        var img = document.createElement('img');
        img.className = 'ls-avatar-img';
        img.src = profile.avatar_url;
        img.alt = name;
        img.referrerPolicy = 'no-referrer';
        img.addEventListener('error', function () {
          avatarFrame.textContent = name.charAt(0).toUpperCase();
        });
        avatarFrame.appendChild(img);
      } else {
        avatarFrame.textContent = name.charAt(0).toUpperCase();
      }
    }

    function renderRailAvatar(profile, signedIn) {
      if (!railAvatarEl) return;
      railAvatarEl.innerHTML = '';
      if (!signedIn) {
        railAvatarEl.innerHTML = [
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">',
          '  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>',
          '  <circle cx="12" cy="7" r="4"></circle>',
          '</svg>'
        ].join('');
        return;
      }
      var name = (profile && profile.pen_name) || 'L';
      if (profile && profile.avatar_url) {
        var img = document.createElement('img');
        img.className = 'ls-avatar-img';
        img.src = profile.avatar_url;
        img.alt = name;
        img.referrerPolicy = 'no-referrer';
        img.addEventListener('error', function () {
          railAvatarEl.textContent = name.charAt(0).toUpperCase();
        });
        railAvatarEl.appendChild(img);
      } else {
        railAvatarEl.textContent = name.charAt(0).toUpperCase();
      }
    }

    function syncMobileTrigger(profile, signedIn) {
      if (!existingTrigger) return;
      existingTrigger.classList.toggle('is-authenticated', signedIn);
      if (!signedIn) {
        existingTrigger.innerHTML = defaultTriggerHtml;
        existingTrigger.title = 'Sign in · Personal Profile';
        return;
      }
      var name = (profile && profile.pen_name) || 'Writer';
      existingTrigger.title = name + ' · Writer Profile';
      existingTrigger.innerHTML = '';
      if (profile && profile.avatar_url) {
        var img = document.createElement('img');
        img.className = 'ls-avatar-img';
        img.src = profile.avatar_url;
        img.alt = name;
        img.referrerPolicy = 'no-referrer';
        img.addEventListener('error', function () {
          existingTrigger.textContent = name.charAt(0).toUpperCase();
        });
        existingTrigger.appendChild(img);
      } else {
        existingTrigger.textContent = name.charAt(0).toUpperCase();
      }
    }

    function updateRailBadges(pubTotal, savedTotal) {
      if (railPubBadge && typeof pubTotal === 'number') {
        railPubBadge.textContent = String(pubTotal);
        railPubBadge.hidden = pubTotal <= 0;
      }
      if (railSavedBadge && typeof savedTotal === 'number') {
        railSavedBadge.textContent = String(savedTotal);
        railSavedBadge.hidden = savedTotal <= 0;
      }
    }

    function syncRailActiveTab(tabName) {
      railNavBtns.forEach(function (btn) {
        if (!btn.classList.contains('ls-rail-btn')) return;
        btn.classList.toggle('is-active', btn.dataset.lsRail === tabName);
      });
    }

    function renderWorksList(container, items, emptyText, options) {
      var opts = options || {};
      container.innerHTML = '';
      if (!items || !items.length) {
        var empty = document.createElement('p');
        empty.className = 'ls-empty';
        empty.textContent = emptyText;
        container.appendChild(empty);
        return;
      }

      items.forEach(function (item) {
        var card = document.createElement('article');
        card.className = 'ls-work-card';

        var top = document.createElement('div');
        top.className = 'ls-work-top';

        var badge = document.createElement('span');
        badge.className = 'form-stamp form-stamp-' + (item.form_code || 'shayari');
        badge.textContent = formatFormLabel(item.form_code);

        var wah = document.createElement('span');
        wah.className = 'ls-work-wah';
        wah.textContent = '✦ ' + (typeof item.wah_count === 'number' ? item.wah_count : 0);

        top.appendChild(badge);
        top.appendChild(wah);

        var link = document.createElement('a');
        link.className = 'ls-work-title';
        link.href = buildWorkHref(item);
        link.textContent = item.title || (item.body ? item.body.split('\n')[0] : 'Untitled Verse');

        var meta = document.createElement('div');
        meta.className = 'ls-work-meta';
        var author = document.createElement('span');
        author.textContent = '— ' + (item.author_name || 'You');
        meta.appendChild(author);

        if (opts.removable && item.id) {
          var removeBtn = document.createElement('button');
          removeBtn.type = 'button';
          removeBtn.className = 'ls-work-remove';
          removeBtn.textContent = 'Remove';
          removeBtn.addEventListener('click', function () {
            removeBtn.disabled = true;
            api.removeSavedWork(item.id)
              .then(function () { loadSavedTab(); })
              .catch(function () { removeBtn.disabled = false; });
          });
          meta.appendChild(removeBtn);
        }

        card.appendChild(top);
        card.appendChild(link);
        card.appendChild(meta);
        container.appendChild(card);
      });
    }

    function setEditMode(editing) {
      isEditingProfile = Boolean(editing);
      if (profileView) profileView.hidden = isEditingProfile;
      if (identityForm) identityForm.hidden = !isEditingProfile;
      if (isEditingProfile) {
        var session = getStoredSession();
        var profile = session && session.profile ? session.profile : null;
        if (profile) {
          usernameInput.value = profile.username || '';
          pennameInput.value = profile.pen_name || '';
          bioInput.value = profile.bio || '';
        }
        usernameAvailable = true;
        usernameStatus.textContent = '';
        usernameStatus.className = 'ls-availability';
        setStatus(formStatus, '', '');
        setStatus(profileSavedMsg, '', '');
        usernameInput.focus();
      }
    }

    function syncUnsyncedLocalWorks(remoteItems, profile) {
      if (!canUseApi || !getAuthToken() || isSyncingLocalWorks) return;
      var localPosts = readLocalPosts();
      var remoteSigs = {};
      (remoteItems || []).forEach(function (item) {
        if (!item) return;
        remoteSigs[makeWorkSignature(item.form_code || item.form, item.title, item.body)] = true;
      });

      var unsynced = localPosts.filter(function (p) {
        if (!p || p.owned !== true) return false;
        if (!/^p-/.test(String(p.id || ''))) return false;
        return !remoteSigs[makeWorkSignature(p.form, p.title, p.body)];
      });
      if (!unsynced.length) return;

      isSyncingLocalWorks = true;
      var upgradedAny = false;

      var chain = Promise.resolve();
      unsynced.forEach(function (localPost) {
        chain = chain.then(function () {
          return api.publishWork({
            form_code: localPost.form || 'shayari',
            title: localPost.title || '',
            body: localPost.body || ''
          }).then(function (res) {
            if (!res || !res.work || !res.work.id) return;
            var latest = readLocalPosts();
            latest.forEach(function (entry) {
              if (entry && entry.id === localPost.id) {
                entry.id = res.work.id;
                entry.author = res.work.author_name || (profile && profile.pen_name) || entry.author;
                entry.share_path = res.work.share_path || '';
                entry.share_url = res.work.share_url || '';
                upgradedAny = true;
              }
            });
            saveLocalPosts(latest);
          }).catch(function () {});
        });
      });

      chain.then(function () {
        isSyncingLocalWorks = false;
        if (upgradedAny) {
          try {
            window.dispatchEvent(new CustomEvent('lafzon:works-changed'));
          } catch (_e) {}
          loadPublishedTab();
        }
      }).catch(function () {
        isSyncingLocalWorks = false;
      });
    }

    function syncProfileUI() {
      var session = getStoredSession();
      var profile = session && session.profile ? session.profile : null;
      var token = getAuthToken();
      var signedIn = Boolean(profile && token);
      var myPageHref = buildMyPoetPageHref(profile);

      guestBox.hidden = signedIn;
      authContent.hidden = !signedIn;
      renderRailAvatar(profile, signedIn);
      syncMobileTrigger(profile, signedIn);

      if (railAccountBtn) railAccountBtn.classList.toggle('is-signed-in', signedIn);
      if (railAccountLabel) railAccountLabel.textContent = signedIn ? 'Studio' : 'Sign in';
      if (railMyPageLink) {
        railMyPageLink.hidden = !signedIn;
        railMyPageLink.href = myPageHref;
      }
      if (myPageLink) myPageLink.href = myPageHref;

      if (!signedIn) {
        lastLoadedToken = '';
        pubCount.textContent = '0';
        savedCount.textContent = '0';
        updateRailBadges(0, 0);
        renderWorksList(pubList, [], 'Sign in with Google to view your published writings.');
        renderWorksList(savedList, [], 'Sign in with Google to view your saved writings.');
        return;
      }

      renderAvatar(profile);
      displayNameEl.textContent = profile.pen_name || 'Writer';
      handleEl.textContent = '@' + (profile.username || 'writer');
      if (bioDisplayEl) {
        bioDisplayEl.textContent = profile.bio || 'No bio added yet — share a quiet line about your poetry.';
      }
      if (profileView) profileView.hidden = isEditingProfile;
      if (identityForm) identityForm.hidden = !isEditingProfile;
      if (document.activeElement !== usernameInput) usernameInput.value = profile.username || '';
      if (document.activeElement !== pennameInput) pennameInput.value = profile.pen_name || '';
      if (document.activeElement !== bioInput) bioInput.value = profile.bio || '';

      var localMergedPreview = mergePublishedWithLocalOwned([], readLocalPosts(), profile);
      if (localMergedPreview.length > 0 && Number(pubCount.textContent || '0') < localMergedPreview.length) {
        pubCount.textContent = String(localMergedPreview.length);
        updateRailBadges(localMergedPreview.length, undefined);
      }

      if (canUseApi && token !== lastLoadedToken) {
        lastLoadedToken = token;
        api.getPublishedWorks()
          .then(function (data) {
            var remoteItems = (data && data.items) || [];
            var merged = mergePublishedWithLocalOwned(remoteItems, readLocalPosts(), profile);
            pubCount.textContent = String(merged.length);
            updateRailBadges(merged.length, undefined);
            syncUnsyncedLocalWorks(remoteItems, profile);
          })
          .catch(function () {});
        api.getSavedWorks()
          .then(function (data) {
            var total = (data && data.items ? data.items.length : 0);
            savedCount.textContent = String(total);
            updateRailBadges(undefined, total);
          })
          .catch(function () {});
      }
    }

    function loadPublishedTab() {
      var session = getStoredSession();
      var profile = session && session.profile ? session.profile : null;
      var localPosts = readLocalPosts();
      if (!getAuthToken()) return;
      if (!canUseApi) {
        var offlineMerged = mergePublishedWithLocalOwned([], localPosts, profile);
        pubCount.textContent = String(offlineMerged.length);
        updateRailBadges(offlineMerged.length, undefined);
        renderWorksList(pubList, offlineMerged, 'You have not published any writings yet. Tap “Write a new verse” to begin.');
        return;
      }
      pubList.innerHTML = '<p class="ls-empty">Loading published writings…</p>';
      api.getPublishedWorks()
        .then(function (data) {
          var remoteItems = (data && data.items) || [];
          var merged = mergePublishedWithLocalOwned(remoteItems, readLocalPosts(), profile);
          pubCount.textContent = String(merged.length);
          updateRailBadges(merged.length, undefined);
          renderWorksList(pubList, merged, 'You have not published any writings yet. Tap “Write a new verse” to begin.');
          syncUnsyncedLocalWorks(remoteItems, profile);
        })
        .catch(function () {
          var fallbackMerged = mergePublishedWithLocalOwned([], readLocalPosts(), profile);
          pubCount.textContent = String(fallbackMerged.length);
          updateRailBadges(fallbackMerged.length, undefined);
          if (fallbackMerged.length) {
            renderWorksList(pubList, fallbackMerged, '');
          } else {
            renderWorksList(pubList, [], 'Could not load published writings right now.');
          }
        });
    }

    function loadSavedTab() {
      if (!canUseApi || !getAuthToken()) return;
      savedList.innerHTML = '<p class="ls-empty">Loading saved writings…</p>';
      api.getSavedWorks()
        .then(function (data) {
          var items = (data && data.items) || [];
          savedCount.textContent = String(items.length);
          updateRailBadges(undefined, items.length);
          if (savedNote) {
            savedNote.textContent = data && data.source === 'work_wahs'
              ? 'Showing verses you applauded (Wah) on lafzon.'
              : 'Your bookmarked writings on lafzon.';
          }
          renderWorksList(savedList, items, 'No saved writings yet. Applaud or save a verse to keep it here.', { removable: true });
        })
        .catch(function () {
          renderWorksList(savedList, [], 'Could not load saved writings right now.');
        });
    }

    function switchTab(tabName) {
      activeTab = tabName;
      tabs.forEach(function (t) {
        var on = t.dataset.lsTab === tabName;
        t.classList.toggle('is-active', on);
        t.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      panels.forEach(function (p) {
        p.hidden = p.dataset.lsPanel !== tabName;
      });
      syncRailActiveTab(tabName);
      if (tabName === 'published') loadPublishedTab();
      if (tabName === 'saved') loadSavedTab();
    }

    function openSidebar(tabName) {
      setEditMode(false);
      setStatus(profileSavedMsg, '', '');
      syncProfileUI();
      if (tabName) switchTab(tabName);
      aside.classList.add('is-open');
      aside.setAttribute('aria-hidden', 'false');
      backdrop.classList.add('is-open');
      backdrop.setAttribute('aria-hidden', 'false');
      rail.classList.add('is-open');
      if (railToggleBtn) railToggleBtn.setAttribute('aria-expanded', 'true');
      document.body.style.overflow = 'hidden';
      if (getAuthToken() && canUseApi) {
        loadPublishedTab();
        loadSavedTab();
      }
      if (closeBtn) closeBtn.focus();
    }

    function closeSidebar() {
      aside.classList.remove('is-open');
      aside.setAttribute('aria-hidden', 'true');
      backdrop.classList.remove('is-open');
      backdrop.setAttribute('aria-hidden', 'true');
      rail.classList.remove('is-open');
      if (railToggleBtn) railToggleBtn.setAttribute('aria-expanded', 'false');
      document.body.style.overflow = '';
    }

    // Intercept top-left profile button to open the new Left Sliding Sidebar
    if (existingTrigger) {
      existingTrigger.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopImmediatePropagation();
        openSidebar(activeTab);
      }, true);
    }

    railNavBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        openSidebar(btn.dataset.lsRail);
      });
    });

    if (railToggleBtn) {
      railToggleBtn.addEventListener('click', function () {
        if (aside.classList.contains('is-open')) {
          closeSidebar();
        } else {
          openSidebar(activeTab);
        }
      });
    }

    closeBtn.addEventListener('click', closeSidebar);
    backdrop.addEventListener('click', closeSidebar);
    tabs.forEach(function (t) {
      t.addEventListener('click', function () { switchTab(t.dataset.lsTab); });
    });

    function triggerPageLetterbox() {
      closeSidebar();
      var candidates = Array.prototype.slice.call(document.querySelectorAll('[data-open-letterbox]'));
      var externalBtn = candidates.find(function (el) {
        return !rail.contains(el) && !aside.contains(el);
      });
      if (externalBtn) externalBtn.click();
    }

    var railWriteBtn = rail.querySelector('.ls-rail-write');
    if (railWriteBtn) {
      railWriteBtn.addEventListener('click', triggerPageLetterbox);
    }

    if (writeBtn) {
      writeBtn.addEventListener('click', triggerPageLetterbox);
    }

    if (googleBtn && authClient) {
      googleBtn.addEventListener('click', function () {
        if (!canUseApi) return;
        googleBtn.disabled = true;
        authClient.startGoogleSignIn({}).catch(function () {
          googleBtn.disabled = false;
        });
      });
    }

    // Live debounced username availability check
    usernameInput.addEventListener('input', function () {
      var candidate = usernameInput.value.trim().toLowerCase();
      usernameInput.value = candidate;
      clearTimeout(usernameTimer);
      setStatus(formStatus, '', '');

      if (!candidate) {
        usernameAvailable = false;
        usernameStatus.textContent = '';
        usernameStatus.className = 'ls-availability';
        return;
      }

      usernameStatus.textContent = 'Checking availability…';
      usernameStatus.className = 'ls-availability is-checking';
      var seq = ++usernameReqSeq;

      usernameTimer = setTimeout(function () {
        api.checkUsername(candidate)
          .then(function (res) {
            if (seq !== usernameReqSeq) return;
            usernameAvailable = Boolean(res.available);
            usernameStatus.textContent = res.available
              ? (res.isCurrent ? '✓ Current username' : '✓ @' + res.username + ' is available')
              : '✕ ' + (res.reason || 'Already taken');
            usernameStatus.className = 'ls-availability ' + (res.available ? 'is-ok' : 'is-taken');
          })
          .catch(function () {
            if (seq !== usernameReqSeq) return;
            usernameStatus.textContent = 'Could not check availability right now.';
            usernameStatus.className = 'ls-availability';
          });
      }, 280);
    });

    if (editProfileBtn) {
      editProfileBtn.addEventListener('click', function () {
        setEditMode(true);
      });
    }

    if (cancelEditBtn) {
      cancelEditBtn.addEventListener('click', function () {
        setEditMode(false);
      });
    }

    // Save identity (username + pen name + bio)
    identityForm.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!usernameAvailable) {
        setStatus(formStatus, 'Please choose an available username before saving.', 'err');
        usernameInput.focus();
        return;
      }

      saveBtn.disabled = true;
      setStatus(formStatus, 'Saving profile…', '');
      api.updateIdentity({
        username: usernameInput.value.trim().toLowerCase(),
        pen_name: pennameInput.value.trim(),
        bio: bioInput.value.trim()
      })
        .then(function () {
          syncProfileUI();
          setEditMode(false);
          setStatus(profileSavedMsg, 'Profile saved ✓', 'ok');
        })
        .catch(function (err) {
          setStatus(formStatus, (err && err.message) || 'Could not update profile.', 'err');
        })
        .finally(function () {
          saveBtn.disabled = false;
        });
    });

    // Avatar photo upload (resize + magic-byte-verified API upload)
    avatarInput.addEventListener('change', function () {
      var file = avatarInput.files && avatarInput.files[0];
      if (!file) return;
      setStatus(avatarStatus, 'Uploading portrait…', '');

      compressImageFileToDataUrl(file, 256)
        .then(function (dataUrl) {
          return api.uploadAvatar(dataUrl);
        })
        .then(function (res) {
          if (res && res.profile) {
            renderAvatar(res.profile);
            syncProfileUI();
          }
          setStatus(avatarStatus, 'Portrait updated ✓', 'ok');
        })
        .catch(function (err) {
          setStatus(avatarStatus, (err && err.message) || 'Upload failed.', 'err');
        })
        .finally(function () {
          avatarInput.value = '';
        });
    });

    signoutBtn.addEventListener('click', function () {
      if (!authClient) return;
      authClient.signOut({}).then(function () {
        syncProfileUI();
        closeSidebar();
        window.location.reload();
      });
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && aside.classList.contains('is-open')) {
        closeSidebar();
      }
    });

    window.addEventListener('lafzon:auth-changed', syncProfileUI);
    window.addEventListener('lafzon:works-changed', function () {
      if (getAuthToken()) loadPublishedTab();
    });
    window.addEventListener('storage', function (e) {
      if (!e || e.key === AUTH_TOKEN_KEY || e.key === AUTH_SESSION_KEY) {
        syncProfileUI();
      } else if (e.key === POSTS_STORAGE_KEY && getAuthToken()) {
        loadPublishedTab();
      }
    });

    syncProfileUI();
    return { open: openSidebar, close: closeSidebar, switchTab: switchTab, sync: syncProfileUI };
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', mountProfileSidebar);
    } else {
      mountProfileSidebar();
    }
  }

  return {
    createSidebarApiClient: createSidebarApiClient,
    formatFormLabel: formatFormLabel,
    buildWorkHref: buildWorkHref,
    buildMyPoetPageHref: buildMyPoetPageHref,
    mergePublishedWithLocalOwned: mergePublishedWithLocalOwned,
    mountProfileSidebar: mountProfileSidebar
  };
});
