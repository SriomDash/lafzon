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
      '          <label class="ls-upload-btn" for="ls-avatar-input">Upload photo</label>',
      '          <input class="sr-only" id="ls-avatar-input" type="file" accept="image/jpeg,image/png,image/webp,image/gif">',
      '        </div>',
      '      </div>',
      '      <p class="ls-status-msg" id="ls-avatar-status" role="status"></p>',
      '      <form class="ls-form" id="ls-identity-form" novalidate>',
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
      '        <button class="btn-crimson ls-save-btn" id="ls-save-identity" type="submit">Save Changes</button>',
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

    document.body.appendChild(backdrop);
    document.body.appendChild(aside);

    var closeBtn = aside.querySelector('#ls-close-btn');
    var tabs = Array.prototype.slice.call(aside.querySelectorAll('.ls-tab'));
    var panels = Array.prototype.slice.call(aside.querySelectorAll('.ls-panel'));
    var guestBox = aside.querySelector('#ls-guest-box');
    var authContent = aside.querySelector('#ls-auth-content');
    var googleBtn = aside.querySelector('#ls-google-btn');
    var avatarFrame = aside.querySelector('#ls-avatar-frame');
    var avatarInput = aside.querySelector('#ls-avatar-input');
    var avatarStatus = aside.querySelector('#ls-avatar-status');
    var displayNameEl = aside.querySelector('#ls-display-name');
    var handleEl = aside.querySelector('#ls-handle');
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

    function syncProfileUI() {
      var session = getStoredSession();
      var profile = session && session.profile ? session.profile : null;
      var signedIn = Boolean(profile && getAuthToken());

      guestBox.hidden = signedIn;
      authContent.hidden = !signedIn;

      if (!signedIn) {
        pubCount.textContent = '0';
        savedCount.textContent = '0';
        renderWorksList(pubList, [], 'Sign in with Google to view your published writings.');
        renderWorksList(savedList, [], 'Sign in with Google to view your saved writings.');
        return;
      }

      renderAvatar(profile);
      displayNameEl.textContent = profile.pen_name || 'Writer';
      handleEl.textContent = '@' + (profile.username || 'writer');
      if (document.activeElement !== usernameInput) usernameInput.value = profile.username || '';
      if (document.activeElement !== pennameInput) pennameInput.value = profile.pen_name || '';
      if (document.activeElement !== bioInput) bioInput.value = profile.bio || '';
    }

    function loadPublishedTab() {
      if (!canUseApi || !getAuthToken()) return;
      pubList.innerHTML = '<p class="ls-empty">Loading published writings…</p>';
      api.getPublishedWorks()
        .then(function (data) {
          var items = (data && data.items) || [];
          pubCount.textContent = String(items.length);
          renderWorksList(pubList, items, 'You have not published any writings yet. Tap “Write a new verse” to begin.');
        })
        .catch(function () {
          renderWorksList(pubList, [], 'Could not load published writings right now.');
        });
    }

    function loadSavedTab() {
      if (!canUseApi || !getAuthToken()) return;
      savedList.innerHTML = '<p class="ls-empty">Loading saved writings…</p>';
      api.getSavedWorks()
        .then(function (data) {
          var items = (data && data.items) || [];
          savedCount.textContent = String(items.length);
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
      if (tabName === 'published') loadPublishedTab();
      if (tabName === 'saved') loadSavedTab();
    }

    function openSidebar(tabName) {
      syncProfileUI();
      if (tabName) switchTab(tabName);
      aside.classList.add('is-open');
      aside.setAttribute('aria-hidden', 'false');
      backdrop.classList.add('is-open');
      backdrop.setAttribute('aria-hidden', 'false');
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
      document.body.style.overflow = '';
    }

    // Intercept top-left profile button to open the new Left Sliding Sidebar
    var existingTrigger = document.getElementById('open-profile-drawer');
    if (existingTrigger) {
      existingTrigger.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopImmediatePropagation();
        openSidebar(activeTab);
      }, true);
    }

    closeBtn.addEventListener('click', closeSidebar);
    backdrop.addEventListener('click', closeSidebar);
    tabs.forEach(function (t) {
      t.addEventListener('click', function () { switchTab(t.dataset.lsTab); });
    });

    if (writeBtn) {
      writeBtn.addEventListener('click', closeSidebar);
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
          setStatus(formStatus, 'Profile updated successfully ✓', 'ok');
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
    mountProfileSidebar: mountProfileSidebar
  };
});
