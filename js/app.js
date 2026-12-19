/**
 * lafzon — 2-Page Vintage Botanical & Editorial Collage Controller
 * Powers:
 *  - Page 1 (Home): Rotating opening couplet + 5-slide curated showcases
 *  - Page 2 (Diwan): Full searchable/filterable anthology with dynamic floral mood
 *  - Both Pages: Velvet/Parchment toggle, floating Pen FAB, aesthetic floral
 *    writing letterbox (form-tinted paper + swapping bottom-left flowers),
 *    and Mehfil focus reading view.
 */
(function (global) {
  'use strict';

  var DATA = global.LAFZON_DATA;
  if (!DATA) return;
  var API = global.LAFZON_API || null;
  var AUTH = global.LAFZON_AUTH || null;

  var ALLOWED_FORMS = DATA.ALLOWED_FORMS;
  var FORM_META = DATA.FORM_META;
  var COUPLETS = DATA.OPENING_COUPLETS || [];
  var SHOWCASES = DATA.SHOWCASES || [];
  var STORAGE = DATA.STORAGE_KEYS;
  var POET_PROFILES = DATA.POET_PROFILES || [];
  var SEED_POSTS = DATA.SEED_POSTS;

  var UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  var CAN_USE_API = window.location.protocol === 'http:' || window.location.protocol === 'https:';

  var VALID_THEMES = ['velvet', 'parchment'];
  var THEME_HEX = { velvet: '#0F0C0A', parchment: '#EAE0CC' };
  var REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ------------------------------------------------------------------------
  // 1. Visual Atmosphere Manager (Default: Velvet Obsidian & Oxblood)
  // ------------------------------------------------------------------------
  var root = document.documentElement;
  var themeButtons = Array.prototype.slice.call(document.querySelectorAll('.theme-opt'));
  var metaThemeColor = document.querySelector('meta[name="theme-color"]');

  function resolveInitialTheme() {
    try {
      var saved = localStorage.getItem(STORAGE.theme);
      if (VALID_THEMES.indexOf(saved) !== -1) return saved;
    } catch (e) {}
    return 'velvet';
  }

  function applyTheme(theme, persist) {
    if (VALID_THEMES.indexOf(theme) === -1) return;
    root.setAttribute('data-theme', theme);
    if (metaThemeColor && THEME_HEX[theme]) {
      metaThemeColor.setAttribute('content', THEME_HEX[theme]);
    }
    themeButtons.forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.dataset.themeChoice === theme ? 'true' : 'false');
    });
    if (persist) {
      try { localStorage.setItem(STORAGE.theme, theme); } catch (e) {}
    }
  }

  applyTheme(resolveInitialTheme(), false);
  themeButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      applyTheme(btn.dataset.themeChoice, true);
    });
  });

  // ------------------------------------------------------------------------
  // 2. Reading Progress Thread
  // ------------------------------------------------------------------------
  var progressBar = document.getElementById('reading-progress');
  function updateProgress() {
    if (!progressBar) return;
    var docH = document.documentElement.scrollHeight - window.innerHeight;
    var pct = docH > 0 ? Math.min(1, Math.max(0, window.scrollY / docH)) : 0;
    progressBar.style.transform = 'scaleX(' + pct.toFixed(4) + ')';
  }
  window.addEventListener('scroll', updateProgress, { passive: true });
  window.addEventListener('resize', updateProgress, { passive: true });
  updateProgress();

  // ------------------------------------------------------------------------
  // 3. Toast & Floating Mushaira Applause
  // ------------------------------------------------------------------------
  var toastEl = document.getElementById('toast');
  var toastTimer = null;

  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add('is-shown');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove('is-shown');
    }, 2600);
  }

  function spawnWahFloat(anchorEl) {
    if (REDUCED_MOTION || !anchorEl) return;
    var rect = anchorEl.getBoundingClientRect();
    var mote = document.createElement('span');
    mote.className = 'wah-float';
    mote.setAttribute('aria-hidden', 'true');
    mote.textContent = 'वाह ✦';
    mote.style.left = (rect.left + rect.width / 2) + 'px';
    mote.style.top = (rect.top - 4) + 'px';
    document.body.appendChild(mote);
    setTimeout(function () {
      if (mote.parentNode) mote.parentNode.removeChild(mote);
    }, 1250);
  }

  // ------------------------------------------------------------------------
  // 4. Multilingual Script Detection & Utilities
  // ------------------------------------------------------------------------
  function detectScript(text) {
    if (!text) return 'ro';
    var ur = (text.match(/[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length;
    var hi = (text.match(/[\u0900-\u097F]/g) || []).length;
    if (ur > 0 && ur >= hi) return 'ur';
    if (hi > 0) return 'hi';
    return 'ro';
  }

  function applyScriptClass(el, text) {
    var sc = detectScript(text);
    el.classList.remove('script-hi', 'script-ur', 'script-ro');
    el.classList.add('script-' + sc);
    el.dir = sc === 'ur' ? 'rtl' : 'ltr';
    el.lang = sc === 'ro' ? 'en' : sc;
    return sc;
  }

  function padTwo(num) {
    return num < 10 ? '0' + num : String(num);
  }

  function timeAgo(ts) {
    var diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diff < 45) return 'Just now';
    if (diff < 3600) return Math.floor(diff / 60) + 'm ago';
    if (diff < 86400) return Math.floor(diff / 3600) + 'h ago';
    var days = Math.floor(diff / 86400);
    if (days < 30) return days + 'd ago';
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  function copyText(text, btn) {
    var original = btn.textContent;
    function done() {
      btn.textContent = 'Copied';
      showToast('Verse copied with attribution');
      setTimeout(function () { btn.textContent = original; }, 1500);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else {
      fallback();
    }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); } catch (e) {}
      document.body.removeChild(ta);
    }
  }

  // ------------------------------------------------------------------------
  // 5. Storage Helpers (Ready to swap for GET/POST /api/posts later)
  // ------------------------------------------------------------------------
  function loadPosts() {
    try {
      var raw = localStorage.getItem(STORAGE.posts);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter(function (p) {
            return p && ALLOWED_FORMS.indexOf(p.form) !== -1 && typeof p.body === 'string' && p.body.trim();
          });
        }
      }
    } catch (e) {}
    return SEED_POSTS.slice();
  }

  function savePosts() {
    try { localStorage.setItem(STORAGE.posts, JSON.stringify(posts)); } catch (e) {}
  }

  function loadWah() {
    try {
      var parsed = JSON.parse(localStorage.getItem(STORAGE.wah) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function saveWah() {
    try { localStorage.setItem(STORAGE.wah, JSON.stringify(wahIds)); } catch (e) {}
  }

  var posts = loadPosts();
  var wahIds = loadWah();

  // Merge showcase creations into the full searchable catalog (deduplicated)
  function ensureCatalogPosts() {
    var seenBodies = {};
    posts.forEach(function (p) {
      seenBodies[p.body.trim()] = true;
    });
    var idxOffset = 1;
    SHOWCASES.forEach(function (shelf) {
      shelf.slides.forEach(function (slide) {
        var key = (slide.body || '').trim();
        if (!key || seenBodies[key]) return;
        seenBodies[key] = true;
        posts.push({
          id: slide.id,
          form: slide.form,
          title: slide.title || '',
          body: slide.body,
          author: slide.author || 'lafzon',
          createdAt: Date.now() - 1000 * 60 * 60 * (48 + idxOffset * 6),
          wah: slide.wah || 0,
          owned: false
        });
        idxOffset++;
      });
    });
  }
  ensureCatalogPosts();

  // ------------------------------------------------------------------------
  // 5a. Poet Dossier & Work Detail Helpers (Live /api/poets + /api/work with Offline Fallback)
  // ------------------------------------------------------------------------
  function getPoetInitials(name) {
    var parts = String(name || 'L').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'L';
    if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
    return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
  }

  function slugifyPenName(name) {
    return String(name || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  }

  function normalizeHandleKey(raw) {
    return String(raw || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function computePoetFormCounts(writings) {
    var counts = { all: 0, ghazal: 0, shayari: 0, nazm: 0 };
    (writings || []).forEach(function (w) {
      counts.all += 1;
      if (w && Object.prototype.hasOwnProperty.call(counts, w.form_code)) {
        counts[w.form_code] += 1;
      }
    });
    return counts;
  }

  function formatJoinDate(isoStr) {
    if (!isoStr) return '';
    try {
      var d = new Date(isoStr);
      if (!Number.isFinite(d.getTime())) return '';
      return d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
    } catch (e) {
      return '';
    }
  }

  function createPoetPortraitEl(poet, sizeClass) {
    var frame = document.createElement('div');
    frame.className = 'poet-portrait ' + (sizeClass || 'poet-portrait-lg');

    function mountMonogram() {
      frame.innerHTML = '';
      var mono = document.createElement('span');
      mono.className = 'poet-monogram';
      mono.setAttribute('aria-hidden', 'true');
      mono.textContent = getPoetInitials(poet.pen_name || poet.username);
      frame.appendChild(mono);
    }

    if (poet && poet.avatar_url) {
      var img = document.createElement('img');
      img.className = 'poet-portrait-img';
      img.src = poet.avatar_url;
      img.alt = 'Portrait of ' + (poet.pen_name || poet.username || 'poet');
      img.loading = 'lazy';
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', mountMonogram);
      frame.appendChild(img);
    } else {
      mountMonogram();
    }

    return frame;
  }

  function buildLocalPoetsIndex(options) {
    var q = String((options && options.q) || '').trim().toLowerCase();
    var username = String((options && options.username) || '').trim().toLowerCase();
    var form = options && options.form && options.form !== 'all' ? options.form : null;

    var profileByKey = {};
    POET_PROFILES.forEach(function (prof) {
      var key = prof.pen_name.toLowerCase();
      profileByKey[key] = {
        id: prof.username,
        username: prof.username,
        pen_name: prof.pen_name,
        avatar_url: prof.avatar_url || null,
        bio: prof.bio || '',
        is_verified: Boolean(prof.is_verified),
        writings: []
      };
    });

    posts.forEach(function (p) {
      if (form && p.form !== form) return;
      var authorName = (p.author || 'Anonymous').trim();
      var key = authorName.toLowerCase();
      if (!profileByKey[key]) {
        profileByKey[key] = {
          id: slugifyPenName(authorName) || 'writer',
          username: slugifyPenName(authorName) || 'writer',
          pen_name: authorName,
          avatar_url: null,
          bio: 'Independent writer sharing original verse on lafzon.',
          is_verified: false,
          writings: []
        };
      }
      var firstLine = (p.body || '').split('\n')[0];
      profileByKey[key].writings.push({
        id: p.id,
        title: p.title || firstLine || 'Untitled Verse',
        form_code: p.form,
        form_label: (FORM_META[p.form] && FORM_META[p.form].label) || p.form,
        script_code: detectScript(p.body),
        wah_count: typeof p.wah === 'number' ? p.wah : 0,
        views_count: 0,
        created_at: new Date(p.createdAt || Date.now()).toISOString()
      });
    });

    var allPoets = Object.keys(profileByKey).map(function (k) {
      var entry = profileByKey[k];
      entry.writings.sort(function (a, b) {
        return (b.wah_count || 0) - (a.wah_count || 0);
      });
      entry.writings_count = entry.writings.length;
      return entry;
    });

    if (username) {
      var exact = allPoets.filter(function (poet) {
        return poet.username.toLowerCase() === username || poet.pen_name.toLowerCase() === username;
      });
      return exact;
    }

    var filtered = allPoets.filter(function (poet) {
      if (!poet.writings.length) return false;
      if (!q) return true;
      return poet.pen_name.toLowerCase().indexOf(q) !== -1 ||
        poet.username.toLowerCase().indexOf(q) !== -1;
    });

    filtered.sort(function (a, b) {
      if (a.is_verified !== b.is_verified) return a.is_verified ? -1 : 1;
      return a.pen_name.localeCompare(b.pen_name);
    });

    return filtered;
  }

  function fetchPoetsDossiers(options) {
    var opts = options || {};
    var params = new URLSearchParams();
    if (opts.username) params.set('username', opts.username);
    else if (opts.q) params.set('q', opts.q);
    if (opts.form && opts.form !== 'all') params.set('form', opts.form);
    if (opts.limit) params.set('limit', String(opts.limit));

    if (!CAN_USE_API || typeof window.fetch !== 'function') {
      return Promise.resolve({
        poets: buildLocalPoetsIndex(opts),
        source: 'local'
      });
    }

    var url = '/api/poets' + (params.toString() ? '?' + params.toString() : '');
    return window.fetch(url, { headers: { Accept: 'application/json' } })
      .then(function (resp) {
        if (resp.status === 404) {
          return { ok: true, data: { poets: [] } };
        }
        if (!resp.ok) throw new Error('API unavailable');
        return resp.json();
      })
      .then(function (payload) {
        if (!payload || !payload.ok || !payload.data) throw new Error('Invalid API shape');
        var list = payload.data.poet
          ? [payload.data.poet]
          : (Array.isArray(payload.data.poets) ? payload.data.poets : []);
        return { poets: list, source: 'api' };
      })
      .catch(function () {
        return {
          poets: buildLocalPoetsIndex(opts),
          source: 'local'
        };
      });
  }

  function normalizeLocalPostToDetail(p) {
    return {
      id: p.id,
      form: p.form,
      title: p.title || '',
      body: p.body || '',
      author: p.author || 'Anonymous',
      authorUsername: slugifyPenName(p.author),
      scriptCode: detectScript(p.body),
      wah: typeof p.wah === 'number' ? p.wah : 0,
      views: 0,
      createdAt: p.createdAt || Date.now(),
      dailyAnalytics: []
    };
  }

  var CANONICAL_ORIGIN = 'https://lafzon.in';
  var FORM_TO_URL_TYPE = { ghazal: 'ghazal', nazm: 'nazm', shayari: 'sher', sher: 'sher' };
  var URL_TYPE_TO_FORM = { ghazal: 'ghazal', nazm: 'nazm', sher: 'shayari', shayari: 'shayari' };

  function slugifySegment(raw, maxLen) {
    var limit = maxLen || 96;
    if (raw === undefined || raw === null) return '';
    var text = String(raw).trim().toLowerCase();
    if (typeof text.normalize === 'function') text = text.normalize('NFC');
    text = text
      .replace(/['’`]/g, '')
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (text.length <= limit) return text;
    return text.slice(0, limit).replace(/-+$/g, '');
  }

  function toPoetSlug(name) {
    return slugifySegment(name, 64) || 'poet';
  }

  function toFormUrlType(formCode) {
    var key = String(formCode || '').trim().toLowerCase();
    return FORM_TO_URL_TYPE[key] || 'sher';
  }

  function toTitleSlug(title, fallbackBody) {
    var fromTitle = slugifySegment(title, 96);
    if (fromTitle) return fromTitle;
    var firstLine = String(fallbackBody || '').split(/\r?\n/)[0] || '';
    var words = firstLine.trim().split(/\s+/).slice(0, 6).join(' ');
    return slugifySegment(words, 96) || 'untitled';
  }

  function buildWorkSharePath(work) {
    if (work && work.share_path) return work.share_path;
    var poetRef = (work && (work.authorUsername || work.author_username || work.author || work.author_name)) || 'poet';
    var formRef = (work && (work.form || work.form_code)) || 'shayari';
    var titleRef = (work && work.title) || '';
    var bodyRef = (work && work.body) || '';
    return '/' + toPoetSlug(poetRef) + '/' + toFormUrlType(formRef) + '/' + toTitleSlug(titleRef, bodyRef);
  }

  function buildWorkShareUrl(work) {
    if (work && work.share_url) return work.share_url;
    return CANONICAL_ORIGIN + buildWorkSharePath(work);
  }

  function parseWorkSharePath(pathname) {
    var cleaned = String(pathname || '').split('?')[0].split('#')[0].replace(/^\/+|\/+$/g, '');
    if (!cleaned) return null;
    var parts = cleaned.split('/');
    if (parts.length !== 3) return null;
    var decodeSeg = function (seg) {
      try { return decodeURIComponent(seg); } catch (e) { return seg; }
    };
    var rawPoet = decodeSeg(parts[0]);
    var rawType = decodeSeg(parts[1]).trim().toLowerCase();
    var rawTitle = decodeSeg(parts[2]);
    if (!Object.prototype.hasOwnProperty.call(URL_TYPE_TO_FORM, rawType)) return null;
    var poetSlug = slugifySegment(rawPoet, 64);
    var titleSlug = slugifySegment(rawTitle, 96);
    if (!poetSlug || !titleSlug) return null;
    return {
      poetSlug: poetSlug,
      urlType: FORM_TO_URL_TYPE[rawType],
      formCode: URL_TYPE_TO_FORM[rawType],
      titleSlug: titleSlug
    };
  }

  function shareWorkItem(work, btn) {
    var shareUrl = buildWorkShareUrl(work);
    var shareTitle = (work.title || 'Verse') + ' — ' + (work.author || 'lafzon');
    var firstLine = String(work.body || '').split('\n')[0] || '';
    var shareText = firstLine
      ? firstLine + ' — ' + (work.author || 'lafzon')
      : shareTitle;

    function copyShareLink() {
      var origLabel = btn ? btn.textContent : '';
      function done() {
        if (btn) {
          btn.textContent = 'Link copied';
          setTimeout(function () { btn.textContent = origLabel; }, 1600);
        }
        showToast('Share link copied · ' + shareUrl);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(shareUrl).then(done, fallbackCopy);
      } else {
        fallbackCopy();
      }
      function fallbackCopy() {
        var ta = document.createElement('textarea');
        ta.value = shareUrl;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); done(); } catch (e) {}
        document.body.removeChild(ta);
      }
    }

    if (navigator.share) {
      navigator.share({ title: shareTitle, text: shareText, url: shareUrl })
        .catch(function (err) {
          if (err && err.name === 'AbortError') return;
          copyShareLink();
        });
      return;
    }

    copyShareLink();
  }

  function mapApiWorkPayload(payload) {
    var w = payload.data.work;
    return {
      id: w.id,
      form: w.form_code || 'shayari',
      title: w.title || '',
      body: w.body || '',
      author: w.author_name || 'Anonymous',
      authorUsername: w.author_username || '',
      scriptCode: w.script_code || detectScript(w.body),
      wah: typeof w.wah_count === 'number' ? w.wah_count : 0,
      views: typeof w.views_count === 'number' ? w.views_count : 0,
      createdAt: w.created_at ? new Date(w.created_at).getTime() : Date.now(),
      share_path: w.share_path || buildWorkSharePath(w),
      share_url: w.share_url || buildWorkShareUrl(w),
      dailyAnalytics: Array.isArray(payload.data.dailyAnalytics) ? payload.data.dailyAnalytics : []
    };
  }

  function fetchWorkByPermalink(parsed) {
    var localMatch = posts.find(function (p) {
      if (p.form !== parsed.formCode) return false;
      var matchesPoet = toPoetSlug(p.author) === parsed.poetSlug;
      if (!matchesPoet) return false;
      return toTitleSlug(p.title, p.body) === parsed.titleSlug;
    });

    if (!CAN_USE_API || typeof window.fetch !== 'function') {
      if (localMatch) {
        return Promise.resolve({ work: normalizeLocalPostToDetail(localMatch), source: 'local' });
      }
      return Promise.reject(new Error('Writing not found for this URL.'));
    }

    var qs = new URLSearchParams({
      poet: parsed.poetSlug,
      type: parsed.urlType,
      title: parsed.titleSlug
    }).toString();

    return window.fetch('/api/work?' + qs, { headers: { Accept: 'application/json' } })
      .then(function (resp) {
        if (!resp.ok) throw new Error('Work permalink lookup failed');
        return resp.json();
      })
      .then(function (payload) {
        if (!payload || !payload.ok || !payload.data || !payload.data.work) {
          throw new Error('Invalid work payload');
        }
        return { work: mapApiWorkPayload(payload), source: 'api' };
      })
      .catch(function (err) {
        if (localMatch) {
          return { work: normalizeLocalPostToDetail(localMatch), source: 'local' };
        }
        throw err;
      });
  }

  function fetchWorkDetail(writingId) {
    var localMatch = posts.find(function (p) { return p.id === writingId; });

    if (!CAN_USE_API || typeof window.fetch !== 'function' || !UUID_PATTERN.test(String(writingId || ''))) {
      if (localMatch) {
        return Promise.resolve({ work: normalizeLocalPostToDetail(localMatch), source: 'local' });
      }
      return Promise.reject(new Error('Writing not found.'));
    }

    return window.fetch('/api/work?id=' + encodeURIComponent(writingId), {
      headers: { Accept: 'application/json' }
    })
      .then(function (resp) {
        if (!resp.ok) throw new Error('Work fetch failed');
        return resp.json();
      })
      .then(function (payload) {
        if (!payload || !payload.ok || !payload.data || !payload.data.work) {
          throw new Error('Invalid work detail payload');
        }
        return {
          work: mapApiWorkPayload(payload),
          source: 'api'
        };
      })
      .catch(function (err) {
        if (localMatch) {
          return { work: normalizeLocalPostToDetail(localMatch), source: 'local' };
        }
        throw err;
      });
  }

  // ------------------------------------------------------------------------
  // 5b. Hidden Top-Left Personal Profile Drawer (Google OAuth + JWT Sync)
  // ------------------------------------------------------------------------
  var profileOpenBtn = document.getElementById('open-profile-drawer');
  var profileCloseBtn = document.getElementById('close-profile-drawer');
  var profileDrawer = document.getElementById('profile-drawer');
  var profileBackdrop = document.getElementById('profile-drawer-backdrop');
  var profileAvatarEl = document.getElementById('profile-avatar');
  var profileNameEl = document.getElementById('profile-name');
  var profileRoleEl = document.getElementById('profile-role');
  var profilePostsCountEl = document.getElementById('profile-posts-count');
  var profileWahCountEl = document.getElementById('profile-wah-count');
  var profileWorksLink = document.getElementById('profile-works-link');
  var profileWriteBtn = document.getElementById('profile-write-btn');
  var profileAuthBox = document.getElementById('profile-auth-box');
  var googleSigninBtn = document.getElementById('google-signin-btn');
  var profileSignedInPanel = document.getElementById('profile-signed-in-panel');
  var profileBioPreviewEl = document.getElementById('profile-bio-preview');
  var profileEditToggleBtn = document.getElementById('profile-edit-toggle');
  var profileEditForm = document.getElementById('profile-edit-form');
  var profileEditPenInput = document.getElementById('profile-edit-pen');
  var profileEditBioInput = document.getElementById('profile-edit-bio');
  var profileEditCancelBtn = document.getElementById('profile-edit-cancel');
  var profileSaveBtn = document.getElementById('profile-save-btn');
  var authSignoutBtn = document.getElementById('auth-signout-btn');
  var activeAuthSession = AUTH ? AUTH.getStoredSession() : null;

  function renderProfileAvatar(name, avatarUrl) {
    if (!profileAvatarEl) return;
    profileAvatarEl.innerHTML = '';
    if (avatarUrl) {
      var img = document.createElement('img');
      img.className = 'profile-avatar-img';
      img.src = avatarUrl;
      img.alt = name || 'Writer avatar';
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', function () {
        profileAvatarEl.textContent = (name || 'L').charAt(0).toUpperCase();
      });
      profileAvatarEl.appendChild(img);
    } else {
      profileAvatarEl.textContent = (name || 'L').charAt(0).toUpperCase();
    }
  }

  function syncProfileDrawer() {
    var savedPen = '';
    try { savedPen = (localStorage.getItem(STORAGE.author) || '').trim(); } catch (e) {}

    var signedProfile = activeAuthSession && activeAuthSession.profile ? activeAuthSession.profile : null;
    var signedStats = activeAuthSession && activeAuthSession.stats ? activeAuthSession.stats : null;
    var isSignedIn = Boolean(signedProfile);

    var displayName = signedProfile ? signedProfile.pen_name : (savedPen || 'Guest Writer');
    if (profileNameEl) profileNameEl.textContent = displayName;
    if (profileRoleEl) {
      profileRoleEl.textContent = signedProfile && signedProfile.username
        ? '@' + signedProfile.username + ' · Google Verified'
        : 'Independent Voice · lafzon';
    }
    renderProfileAvatar(displayName, signedProfile ? signedProfile.avatar_url : null);

    var ownCount = signedStats && typeof signedStats.worksCount === 'number'
      ? signedStats.worksCount
      : posts.filter(function (p) { return p.owned; }).length;
    var wahCount = signedStats && typeof signedStats.wahsGivenCount === 'number'
      ? Math.max(signedStats.wahsGivenCount, wahIds.length)
      : wahIds.length;

    if (profilePostsCountEl) profilePostsCountEl.textContent = String(ownCount);
    if (profileWahCountEl) profileWahCountEl.textContent = String(wahCount);

    if (profileAuthBox) profileAuthBox.hidden = isSignedIn;
    if (profileSignedInPanel) profileSignedInPanel.hidden = !isSignedIn;
    if (authSignoutBtn) authSignoutBtn.hidden = !isSignedIn;
    if (profileOpenBtn) profileOpenBtn.classList.toggle('is-authenticated', isSignedIn);

    if (isSignedIn) {
      if (profileBioPreviewEl) {
        profileBioPreviewEl.textContent = signedProfile.bio || 'No bio added yet — share a quiet line about your writing.';
      }
      if (profileEditPenInput && document.activeElement !== profileEditPenInput) {
        profileEditPenInput.value = signedProfile.pen_name || '';
      }
      if (profileEditBioInput && document.activeElement !== profileEditBioInput) {
        profileEditBioInput.value = signedProfile.bio || '';
      }
      if (authorEl && !authorEl.value.trim()) {
        authorEl.value = signedProfile.pen_name || '';
      }
      if (signedProfile.pen_name) {
        try { localStorage.setItem(STORAGE.author, signedProfile.pen_name); } catch (e) {}
      }
    }

    if (profileWorksLink) {
      var writerTarget = (signedProfile && signedProfile.username) || savedPen;
      profileWorksLink.href = writerTarget
        ? 'diwan.html?writer=' + encodeURIComponent(writerTarget)
        : 'diwan.html';
    }

    try {
      window.dispatchEvent(new CustomEvent('lafzon:auth-changed', {
        detail: { authenticated: isSignedIn, profile: signedProfile }
      }));
    } catch (e) {}
  }

  function initGoogleOAuthFlow() {
    if (!AUTH || !CAN_USE_API) return;

    // 1. Handle incoming Google OAuth redirect (?code=... or #access_token=...)
    AUTH.completeOAuthCallback({
      search: window.location.search,
      hash: window.location.hash
    }).then(function (callbackRes) {
      if (callbackRes && callbackRes.handled) {
        // Strip OAuth code/hash tokens from the browser address bar immediately
        if (window.history && typeof window.history.replaceState === 'function') {
          try {
            var cleanUrl = new URL(window.location.href);
            cleanUrl.searchParams.delete('code');
            cleanUrl.searchParams.delete('error');
            cleanUrl.searchParams.delete('error_description');
            cleanUrl.hash = '';
            window.history.replaceState({}, '', cleanUrl.pathname + cleanUrl.search);
          } catch (e) {}
        }

        if (callbackRes.session) {
          activeAuthSession = callbackRes.session;
          syncProfileDrawer();
          showToast('Welcome, ' + (callbackRes.session.profile.pen_name || 'Writer') + ' ✦');
          return AUTH.fetchCurrentSession();
        } else if (callbackRes.error) {
          showToast(callbackRes.error);
        }
      }
      return AUTH.fetchCurrentSession();
    }).then(function (meRes) {
      if (meRes && meRes.authenticated && meRes.session) {
        activeAuthSession = meRes.session;
      } else if (meRes && !meRes.authenticated) {
        activeAuthSession = null;
      }
      syncProfileDrawer();
    });
  }

  if (googleSigninBtn && AUTH) {
    googleSigninBtn.addEventListener('click', function () {
      if (!CAN_USE_API) {
        showToast('Open lafzon over HTTPS to sign in with Google');
        return;
      }
      googleSigninBtn.disabled = true;
      AUTH.startGoogleSignIn({}).catch(function (err) {
        googleSigninBtn.disabled = false;
        showToast((err && err.message) || 'Could not start Google sign-in');
      });
    });
  }

  if (profileEditToggleBtn && profileEditForm) {
    profileEditToggleBtn.addEventListener('click', function () {
      profileEditForm.hidden = !profileEditForm.hidden;
      if (!profileEditForm.hidden && profileEditPenInput) {
        profileEditPenInput.focus();
      }
    });
  }

  if (profileEditCancelBtn && profileEditForm) {
    profileEditCancelBtn.addEventListener('click', function () {
      profileEditForm.hidden = true;
    });
  }

  if (profileEditForm && AUTH) {
    profileEditForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var pen = profileEditPenInput ? profileEditPenInput.value.trim() : '';
      var bio = profileEditBioInput ? profileEditBioInput.value.trim() : '';
      if (pen.length < 2) {
        showToast('Pen name must be at least 2 characters');
        return;
      }
      if (profileSaveBtn) profileSaveBtn.disabled = true;
      AUTH.updateProfile({ pen_name: pen, bio: bio })
        .then(function (updated) {
          if (!activeAuthSession) activeAuthSession = {};
          activeAuthSession.profile = updated;
          profileEditForm.hidden = true;
          syncProfileDrawer();
          showToast('Writer profile updated');
        })
        .catch(function (err) {
          showToast((err && err.message) || 'Could not update profile');
        })
        .finally(function () {
          if (profileSaveBtn) profileSaveBtn.disabled = false;
        });
    });
  }

  if (authSignoutBtn && AUTH) {
    authSignoutBtn.addEventListener('click', function () {
      AUTH.signOut({}).then(function () {
        activeAuthSession = null;
        if (profileEditForm) profileEditForm.hidden = true;
        syncProfileDrawer();
        showToast('Signed out of lafzon');
      });
    });
  }

  function openProfileDrawer() {
    if (!profileDrawer) return;
    syncProfileDrawer();
    profileDrawer.classList.add('is-open');
    profileDrawer.setAttribute('aria-hidden', 'false');
    if (profileBackdrop) {
      profileBackdrop.classList.add('is-open');
      profileBackdrop.setAttribute('aria-hidden', 'false');
    }
    if (profileOpenBtn) profileOpenBtn.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
    if (profileCloseBtn) profileCloseBtn.focus();
  }

  function closeProfileDrawer() {
    if (!profileDrawer || !profileDrawer.classList.contains('is-open')) return;
    profileDrawer.classList.remove('is-open');
    profileDrawer.setAttribute('aria-hidden', 'true');
    if (profileBackdrop) {
      profileBackdrop.classList.remove('is-open');
      profileBackdrop.setAttribute('aria-hidden', 'true');
    }
    if (profileOpenBtn) profileOpenBtn.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
  }

  if (profileOpenBtn) profileOpenBtn.addEventListener('click', openProfileDrawer);
  if (profileCloseBtn) profileCloseBtn.addEventListener('click', closeProfileDrawer);
  if (profileBackdrop) profileBackdrop.addEventListener('click', closeProfileDrawer);
  if (profileWriteBtn) profileWriteBtn.addEventListener('click', closeProfileDrawer);
  syncProfileDrawer();
  initGoogleOAuthFlow();

  // ------------------------------------------------------------------------
  // 5c. Top Google-Style Glassmorphic Search Bar (Writers + Creations)
  // ------------------------------------------------------------------------
  var globalSearchShell = document.getElementById('glass-search-shell');
  var globalSearchForm = document.getElementById('global-search-form');
  var globalSearchInput = document.getElementById('global-search-input');
  var globalSearchClear = document.getElementById('global-search-clear');
  var globalSearchDropdown = document.getElementById('global-search-dropdown');

  if (globalSearchForm && globalSearchInput && globalSearchDropdown) {
    initGlobalSearch();
  }

  function initGlobalSearch() {
    var activeIdx = -1;
    var apiDebounce = null;
    var searchSeq = 0;

    function closeDropdown() {
      globalSearchDropdown.classList.remove('is-open');
      globalSearchInput.setAttribute('aria-expanded', 'false');
      activeIdx = -1;
    }

    function openDropdown() {
      globalSearchDropdown.classList.add('is-open');
      globalSearchInput.setAttribute('aria-expanded', 'true');
    }

    function paintDropdown(rawTerm, matchedPoets, matchedWorks) {
      var term = (rawTerm || '').trim().toLowerCase();
      globalSearchDropdown.innerHTML = '';
      activeIdx = -1;

      if (!matchedPoets.length && !matchedWorks.length) {
        var empty = document.createElement('div');
        empty.className = 'search-empty-msg';
        empty.textContent = 'No poets or verses found for “' + rawTerm.trim() + '”.';
        globalSearchDropdown.appendChild(empty);
        openDropdown();
        return;
      }

      if (matchedPoets.length) {
        var wLabel = document.createElement('div');
        wLabel.className = 'search-group-label';
        wLabel.textContent = term ? 'Poets & Independent Writers' : 'Featured Poets';
        globalSearchDropdown.appendChild(wLabel);

        matchedPoets.forEach(function (poet) {
          var a = document.createElement('a');
          a.className = 'search-result-item search-result-poet';
          a.setAttribute('role', 'option');
          a.href = 'diwan.html?writer=' + encodeURIComponent(poet.username || poet.pen_name);

          var left = document.createElement('span');
          left.className = 'search-result-poet-left';
          left.appendChild(createPoetPortraitEl(poet, 'poet-portrait-xs'));

          var main = document.createElement('span');
          main.className = 'search-result-main';

          var title = document.createElement('span');
          title.className = 'search-result-title';
          title.textContent = poet.pen_name;

          var sub = document.createElement('span');
          sub.className = 'search-result-sub';
          var count = typeof poet.writings_count === 'number'
            ? poet.writings_count
            : (poet.writings ? poet.writings.length : 0);
          sub.textContent = poet.bio
            ? poet.bio
            : (count + (count === 1 ? ' inscribed writing' : ' inscribed writings'));

          main.appendChild(title);
          main.appendChild(sub);
          left.appendChild(main);

          var pill = document.createElement('span');
          pill.className = 'search-result-pill pill-writer';
          pill.textContent = count + (count === 1 ? ' writing' : ' writings');

          a.appendChild(left);
          a.appendChild(pill);
          globalSearchDropdown.appendChild(a);
        });
      }

      if (matchedWorks.length) {
        var cLabel = document.createElement('div');
        cLabel.className = 'search-group-label';
        cLabel.textContent = term ? 'Creations' : 'Popular Creations';
        globalSearchDropdown.appendChild(cLabel);

        matchedWorks.forEach(function (p) {
          var a = document.createElement('a');
          a.className = 'search-result-item';
          a.setAttribute('role', 'option');
          a.href = (CAN_USE_API && p.share_path)
            ? encodeURI(p.share_path)
            : 'diwan.html?post=' + encodeURIComponent(p.id);

          var firstLine = (p.body || '').split('\n')[0];
          var main = document.createElement('span');
          main.className = 'search-result-main';

          var title = document.createElement('span');
          title.className = 'search-result-title';
          title.textContent = p.title || firstLine;

          var sub = document.createElement('span');
          sub.className = 'search-result-sub';
          sub.textContent = 'by ' + p.author;

          main.appendChild(title);
          main.appendChild(sub);

          var pill = document.createElement('span');
          pill.className = 'search-result-pill';
          pill.textContent = FORM_META[p.form] ? FORM_META[p.form].label : p.form;

          a.appendChild(main);
          a.appendChild(pill);
          globalSearchDropdown.appendChild(a);
        });
      }

      openDropdown();
    }

    function renderDropdown(rawTerm) {
      var term = (rawTerm || '').trim().toLowerCase();
      var localPoets = buildLocalPoetsIndex({ q: term }).slice(0, term ? 5 : 4);
      var matchedWorks = term
        ? posts.filter(function (p) {
            var hay = ((p.title || '') + ' ' + p.body + ' ' + p.form).toLowerCase();
            return hay.indexOf(term) !== -1;
          }).slice(0, 5)
        : posts.slice(0, 4);

      paintDropdown(rawTerm, localPoets, matchedWorks);

      if (CAN_USE_API) {
        clearTimeout(apiDebounce);
        var mySeq = ++searchSeq;
        apiDebounce = setTimeout(function () {
          var poetsPromise = fetchPoetsDossiers({ q: term, limit: term ? 5 : 4 });
          var searchPromise = API
            ? API.loadLiveSearch({
                canUseApi: CAN_USE_API,
                q: term,
                writerLimit: term ? 5 : 4,
                workLimit: 5,
                fallbackWorks: matchedWorks
              })
            : Promise.resolve({ works: matchedWorks, source: 'local' });

          Promise.all([poetsPromise, searchPromise]).then(function (results) {
            if (mySeq !== searchSeq) return;
            if (document.activeElement !== globalSearchInput && !globalSearchDropdown.classList.contains('is-open')) {
              return;
            }
            var poetsRes = results[0];
            var searchRes = results[1];
            var nextPoets = poetsRes.source === 'api' ? poetsRes.poets : localPoets;
            var nextWorks = searchRes.source === 'api' ? searchRes.works : matchedWorks;
            if (poetsRes.source === 'api' || searchRes.source === 'api') {
              paintDropdown(rawTerm, nextPoets, nextWorks);
            }
          });
        }, 180);
      }
    }

    globalSearchInput.addEventListener('focus', function () {
      renderDropdown(globalSearchInput.value);
    });

    globalSearchInput.addEventListener('input', function () {
      var val = globalSearchInput.value;
      if (globalSearchClear) globalSearchClear.hidden = !val;
      renderDropdown(val);
    });

    if (globalSearchClear) {
      globalSearchClear.addEventListener('click', function () {
        globalSearchInput.value = '';
        globalSearchClear.hidden = true;
        renderDropdown('');
        globalSearchInput.focus();
      });
    }

    globalSearchInput.addEventListener('keydown', function (e) {
      var items = globalSearchDropdown.querySelectorAll('.search-result-item');
      if (e.key === 'ArrowDown' && items.length) {
        e.preventDefault();
        activeIdx = (activeIdx + 1) % items.length;
        items.forEach(function (el, i) { el.classList.toggle('is-active', i === activeIdx); });
        items[activeIdx].scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'ArrowUp' && items.length) {
        e.preventDefault();
        activeIdx = (activeIdx - 1 + items.length) % items.length;
        items.forEach(function (el, i) { el.classList.toggle('is-active', i === activeIdx); });
        items[activeIdx].scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter' && activeIdx >= 0 && items[activeIdx]) {
        e.preventDefault();
        window.location.href = items[activeIdx].getAttribute('href');
      } else if (e.key === 'Escape') {
        closeDropdown();
      }
    });

    globalSearchForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = globalSearchInput.value.trim();
      closeDropdown();
      window.location.href = q
        ? 'diwan.html?q=' + encodeURIComponent(q)
        : 'diwan.html';
    });

    document.addEventListener('click', function (e) {
      if (globalSearchShell && !globalSearchShell.contains(e.target)) {
        closeDropdown();
      }
    });
  }

  // ------------------------------------------------------------------------
  // 6. Mehfil Distraction-Free Reading Modal (Shared Across Pages)
  // ------------------------------------------------------------------------
  var modalEl = document.getElementById('mehfil-modal');
  var modalCloseBtn = document.getElementById('mehfil-close');
  var modalBadgeEl = document.getElementById('mehfil-badge');
  var modalTitleEl = document.getElementById('mehfil-title');
  var modalBodyEl = document.getElementById('mehfil-body');
  var modalSigEl = document.getElementById('mehfil-signature');
  var modalPrevBtn = document.getElementById('mehfil-prev');
  var modalShareBtn = document.getElementById('mehfil-share');
  var modalNextBtn = document.getElementById('mehfil-next');
  var mehfilList = [];
  var mehfilIndex = -1;

  function renderMehfilPage(idx) {
    if (idx < 0 || idx >= mehfilList.length) return;
    mehfilIndex = idx;
    var post = mehfilList[idx];

    modalBadgeEl.className = 'form-stamp form-stamp-' + post.form;
    modalBadgeEl.textContent = FORM_META[post.form].label + ' · ' + FORM_META[post.form].native;

    if (post.title) {
      modalTitleEl.hidden = false;
      modalTitleEl.className = 'mehfil-title';
      applyScriptClass(modalTitleEl, post.title);
      modalTitleEl.textContent = post.title;
    } else {
      modalTitleEl.hidden = true;
      modalTitleEl.textContent = '';
    }

    modalBodyEl.className = 'mehfil-body';
    applyScriptClass(modalBodyEl, post.body);
    modalBodyEl.textContent = post.body;
    modalSigEl.textContent = '— ' + post.author;

    modalPrevBtn.disabled = idx <= 0;
    modalNextBtn.disabled = idx >= mehfilList.length - 1;
    modalPrevBtn.style.opacity = modalPrevBtn.disabled ? '0.35' : '1';
    modalNextBtn.style.opacity = modalNextBtn.disabled ? '0.35' : '1';
  }

  function openMehfilWithList(list, idx) {
    if (!modalEl || !list || !list.length || idx < 0) return;
    mehfilList = list;
    renderMehfilPage(idx);
    modalEl.classList.add('is-open');
    modalEl.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    modalCloseBtn.focus();
  }

  function closeMehfil() {
    if (!modalEl || !modalEl.classList.contains('is-open')) return;
    modalEl.classList.remove('is-open');
    modalEl.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  if (modalCloseBtn) modalCloseBtn.addEventListener('click', closeMehfil);
  if (modalPrevBtn) {
    modalPrevBtn.addEventListener('click', function () {
      if (mehfilIndex > 0) renderMehfilPage(mehfilIndex - 1);
    });
  }
  if (modalShareBtn) {
    modalShareBtn.addEventListener('click', function () {
      if (mehfilIndex >= 0 && mehfilList[mehfilIndex]) {
        shareWorkItem(mehfilList[mehfilIndex], modalShareBtn);
      }
    });
  }
  if (modalNextBtn) {
    modalNextBtn.addEventListener('click', function () {
      if (mehfilIndex < mehfilList.length - 1) renderMehfilPage(mehfilIndex + 1);
    });
  }
  if (modalEl) {
    modalEl.addEventListener('click', function (e) {
      if (e.target === modalEl) closeMehfil();
    });
  }

  // ------------------------------------------------------------------------
  // 7. Compact Aesthetic Floral Writing Letterbox Modal (Both Pages)
  // ------------------------------------------------------------------------
  var letterboxModal = document.getElementById('letterbox-modal');
  var letterboxShell = document.getElementById('letterbox-shell');
  var letterboxMoodEl = document.getElementById('letterbox-mood');
  var closeLetterboxBtn = document.getElementById('close-letterbox');
  var formEl = document.getElementById('post-form');
  var titleEl = document.getElementById('poem-title');
  var titleReqBadge = document.getElementById('title-req-badge');
  var bodyEl = document.getElementById('poem-body');
  var composerRuleHint = document.getElementById('composer-rule-hint');
  var composerCounter = document.getElementById('composer-counter');
  var authorEl = document.getElementById('poem-author');
  var submitBtn = document.getElementById('submit-post');
  var errorEl = document.getElementById('composer-error');
  var selectedForm = 'shayari';
  var onPostCreatedCallback = null;

  try {
    var savedAuthor = localStorage.getItem(STORAGE.author);
    if (savedAuthor && authorEl) authorEl.value = savedAuthor;
  } catch (e) {}

  function countNonEmptyLines(text) {
    return String(text || '')
      .replace(/\r\n/g, '\n')
      .split('\n')
      .filter(function (line) { return line.trim().length > 0; })
      .length;
  }

  function syncComposerMeta() {
    if (!composerCounter) return;
    var meta = FORM_META[selectedForm];
    var maxLen = (meta && meta.maxBodyLen) || 600;
    var raw = bodyEl ? bodyEl.value : '';
    var charCount = raw.length;
    var lineCount = countNonEmptyLines(raw);
    composerCounter.textContent = charCount + ' / ' + maxLen + ' chars · ' + lineCount + (lineCount === 1 ? ' line' : ' lines');
    composerCounter.classList.toggle('is-over-limit', charCount > maxLen);
    composerCounter.classList.toggle('is-near-limit', charCount <= maxLen && charCount >= Math.floor(maxLen * 0.9));
  }

  function setLetterboxForm(form) {
    if (ALLOWED_FORMS.indexOf(form) === -1) return;
    selectedForm = form;
    var meta = FORM_META[form];
    if (letterboxShell) {
      letterboxShell.setAttribute('data-active-form', form);
    }
    if (letterboxMoodEl) {
      letterboxMoodEl.textContent = meta.moodLabel + ' · ' + meta.flowerName;
    }
    document.querySelectorAll('.form-tab').forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.dataset.form === form ? 'true' : 'false');
    });
    if (titleEl) {
      titleEl.placeholder = meta.titlePlaceholder;
      titleEl.required = Boolean(meta.titleRequired);
      titleEl.setAttribute('aria-required', meta.titleRequired ? 'true' : 'false');
      titleEl.maxLength = meta.maxTitleLen || 120;
    }
    if (titleReqBadge) {
      titleReqBadge.textContent = meta.titleRequired ? 'Required' : 'Optional';
      titleReqBadge.classList.toggle('is-required', Boolean(meta.titleRequired));
    }
    if (bodyEl) {
      bodyEl.placeholder = meta.placeholder;
      bodyEl.maxLength = meta.maxBodyLen || 600;
    }
    if (composerRuleHint) {
      composerRuleHint.textContent = meta.ruleHint || '';
    }
    if (submitBtn) submitBtn.textContent = 'Post ' + meta.label;
    if (errorEl) errorEl.textContent = '';
    syncComposerMeta();
  }

  function openLetterbox(initialForm) {
    if (!letterboxModal) return;
    if (initialForm && ALLOWED_FORMS.indexOf(initialForm) !== -1) {
      setLetterboxForm(initialForm);
    }
    letterboxModal.classList.add('is-open');
    letterboxModal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    setTimeout(function () {
      if (bodyEl) bodyEl.focus();
    }, 120);
  }

  function closeLetterbox() {
    if (!letterboxModal || !letterboxModal.classList.contains('is-open')) return;
    letterboxModal.classList.remove('is-open');
    letterboxModal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  document.querySelectorAll('[data-open-letterbox]').forEach(function (trigger) {
    trigger.addEventListener('click', function () {
      openLetterbox(trigger.dataset.openLetterbox || null);
    });
  });

  if (closeLetterboxBtn) closeLetterboxBtn.addEventListener('click', closeLetterbox);
  if (letterboxModal) {
    letterboxModal.addEventListener('click', function (e) {
      if (e.target === letterboxModal) closeLetterbox();
    });
  }

  document.querySelectorAll('.form-tab').forEach(function (btn) {
    btn.addEventListener('click', function () {
      setLetterboxForm(btn.dataset.form);
      if (bodyEl) bodyEl.focus();
    });
  });

  function syncComposerScripts() {
    if (!bodyEl) return;
    applyScriptClass(bodyEl, bodyEl.value);
    bodyEl.style.height = 'auto';
    bodyEl.style.height = Math.max(122, bodyEl.scrollHeight) + 'px';
  }

  if (bodyEl) {
    bodyEl.addEventListener('input', function () {
      if (errorEl) errorEl.textContent = '';
      syncComposerScripts();
      syncComposerMeta();
    });
    bodyEl.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && formEl) {
        e.preventDefault();
        formEl.requestSubmit();
      }
    });
  }

  if (titleEl) {
    titleEl.addEventListener('input', function () {
      if (errorEl) errorEl.textContent = '';
      applyScriptClass(titleEl, titleEl.value);
    });
  }

  if (formEl) {
    formEl.addEventListener('submit', function (e) {
      e.preventDefault();
      if (ALLOWED_FORMS.indexOf(selectedForm) === -1) return;

      var meta = FORM_META[selectedForm];
      var rawTitle = titleEl ? titleEl.value.trim() : '';
      var minTitleLen = meta.minTitleLen || 2;
      var maxTitleLen = meta.maxTitleLen || 120;

      if (meta.titleRequired && rawTitle.length < minTitleLen) {
        errorEl.textContent = 'Please add a title for your ' + meta.label + ' (at least ' + minTitleLen + ' characters).';
        if (titleEl) titleEl.focus();
        return;
      }
      if (rawTitle.length > maxTitleLen) {
        errorEl.textContent = 'Title cannot exceed ' + maxTitleLen + ' characters.';
        if (titleEl) titleEl.focus();
        return;
      }

      var rawBody = bodyEl.value.replace(/\r\n/g, '\n').trim();
      if (!rawBody) {
        errorEl.textContent = 'Please let a few lines rest on the page before posting.';
        bodyEl.focus();
        return;
      }

      var minLines = meta.minLines || 1;
      if (countNonEmptyLines(rawBody) < minLines) {
        errorEl.textContent = selectedForm === 'ghazal'
          ? 'A Ghazal needs at least 4 lines (2 couplets).'
          : 'A ' + meta.label + ' needs at least ' + minLines + ' lines.';
        bodyEl.focus();
        return;
      }

      var maxBodyLen = meta.maxBodyLen || 600;
      if (rawBody.length > maxBodyLen) {
        errorEl.textContent = meta.label + ' cannot exceed ' + maxBodyLen + ' characters.';
        bodyEl.focus();
        return;
      }

      var rawAuthor = authorEl.value.trim();
      if (rawAuthor) {
        try { localStorage.setItem(STORAGE.author, rawAuthor); } catch (err) {}
      }

      // Future API hook: POST /api/posts
      var newPost = {
        id: 'p-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
        form: selectedForm,
        title: rawTitle,
        body: rawBody,
        author: rawAuthor || 'Anonymous',
        createdAt: Date.now(),
        wah: 0,
        owned: true
      };

      posts.unshift(newPost);
      savePosts();
      try {
        window.dispatchEvent(new CustomEvent('lafzon:works-changed'));
      } catch (_evErr) {}

      if (CAN_USE_API && AUTH && typeof AUTH.getToken === 'function' && AUTH.getToken()) {
        var authToken = AUTH.getToken();
        window.fetch('/api/profile/works', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: 'Bearer ' + authToken
          },
          credentials: 'same-origin',
          body: JSON.stringify({
            form_code: newPost.form,
            title: newPost.title,
            body: newPost.body,
            script_code: detectScript(newPost.title + ' ' + newPost.body)
          })
        })
          .then(function (resp) { return resp.json(); })
          .then(function (payload) {
            if (!payload || !payload.ok || !payload.data || !payload.data.work) {
              if (payload && payload.error && payload.error.message) {
                showToast(payload.error.message);
              }
              return;
            }
            var saved = payload.data.work;
            newPost.id = saved.id;
            newPost.author = saved.author_name || newPost.author;
            newPost.share_path = saved.share_path || '';
            newPost.share_url = saved.share_url || '';
            savePosts();
            try {
              window.dispatchEvent(new CustomEvent('lafzon:works-changed'));
            } catch (_evErr2) {}
          })
          .catch(function () {});
      }

      titleEl.value = '';
      bodyEl.value = '';
      errorEl.textContent = '';
      applyScriptClass(titleEl, '');
      syncComposerScripts();
      syncComposerMeta();
      closeLetterbox();

      if (typeof onPostCreatedCallback === 'function') {
        onPostCreatedCallback(newPost);
        showToast(FORM_META[selectedForm].label + ' inscribed into the Diwan');
      } else {
        showToast(FORM_META[selectedForm].label + ' inscribed — view it in Diwan');
      }
    });
  }

  setLetterboxForm('shayari');
  syncComposerScripts();

  // Global Keyboard Shortcuts for Modals
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      closeLetterbox();
      closeMehfil();
      closeProfileDrawer();
    }
    if (modalEl && modalEl.classList.contains('is-open')) {
      if (e.key === 'ArrowLeft' && mehfilIndex > 0) renderMehfilPage(mehfilIndex - 1);
      if (e.key === 'ArrowRight' && mehfilIndex < mehfilList.length - 1) renderMehfilPage(mehfilIndex + 1);
    }
  });

  // ------------------------------------------------------------------------
  // 8. Page 1 (HOME) — Rotating Epigraph + 5-Slide Curated Showcases
  // ------------------------------------------------------------------------
  var epigraphVerseEl = document.getElementById('epigraph-verse');
  var epigraphCreditEl = document.getElementById('epigraph-credit');
  var coupletIndex = 0;

  if (epigraphVerseEl && epigraphCreditEl && COUPLETS.length > 1) {
    setInterval(function () {
      coupletIndex = (coupletIndex + 1) % COUPLETS.length;
      var item = COUPLETS[coupletIndex];
      epigraphVerseEl.style.opacity = '0';
      setTimeout(function () {
        epigraphVerseEl.textContent = item.text;
        epigraphVerseEl.className = 'epigraph-verse' +
          (item.script === 'ur' ? ' is-ur' : item.script === 'ro' ? ' is-ro' : '');
        epigraphVerseEl.dir = item.script === 'ur' ? 'rtl' : 'ltr';
        epigraphVerseEl.lang = item.script === 'ro' ? 'en' : item.script;
        epigraphCreditEl.textContent = item.credit;
        epigraphVerseEl.style.opacity = '1';
      }, 440);
    }, 9500);
  }

  var showcasesRoot = document.getElementById('showcases-root');
  var showcaseTimers = [];
  if (showcasesRoot && SHOWCASES.length) {
    initHomeShowcases(showcasesRoot, SHOWCASES);
    if (CAN_USE_API && API) {
      API.loadLiveShowcases({
        canUseApi: CAN_USE_API,
        fallbackShowcases: SHOWCASES,
        limit: 5
      }).then(function (res) {
        if (res && res.source === 'api' && Array.isArray(res.showcases) && res.showcases.length) {
          initHomeShowcases(showcasesRoot, res.showcases);
        }
      });
    }
  }

  function initHomeShowcases(container, shelves) {
    showcaseTimers.forEach(function (t) { clearInterval(t); });
    showcaseTimers = [];
    container.innerHTML = '';
    shelves.forEach(function (shelf, shelfIdx) {
      var section = document.createElement('section');
      section.className = 'showcase-section reveal-up';
      section.style.setProperty('--delay', (160 + shelfIdx * 70) + 'ms');
      section.setAttribute('aria-labelledby', 'shelf-title-' + shelf.id);

      // Header Row
      var head = document.createElement('div');
      head.className = 'showcase-head';

      var headCopy = document.createElement('div');
      headCopy.className = 'showcase-head-copy';

      var kicker = document.createElement('span');
      kicker.className = 'showcase-kicker';
      kicker.textContent = shelf.kicker;

      var h2 = document.createElement('h2');
      h2.className = 'showcase-title';
      h2.id = 'shelf-title-' + shelf.id;
      h2.textContent = shelf.title;

      var sub = document.createElement('p');
      sub.className = 'showcase-sub';
      sub.textContent = shelf.subtitle;

      headCopy.appendChild(kicker);
      headCopy.appendChild(h2);
      headCopy.appendChild(sub);

      // Controls (Prev / Counter / Next)
      var controls = document.createElement('div');
      controls.className = 'showcase-controls';

      var prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'slider-nav-btn';
      prevBtn.setAttribute('aria-label', 'Previous slide in ' + shelf.title);
      prevBtn.textContent = '←';

      var counter = document.createElement('span');
      counter.className = 'slide-counter';
      counter.textContent = '01 / ' + padTwo(shelf.slides.length);

      var nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'slider-nav-btn';
      nextBtn.setAttribute('aria-label', 'Next slide in ' + shelf.title);
      nextBtn.textContent = '→';

      controls.appendChild(prevBtn);
      controls.appendChild(counter);
      controls.appendChild(nextBtn);

      head.appendChild(headCopy);
      head.appendChild(controls);
      section.appendChild(head);

      // Slider Viewport & Track
      var viewport = document.createElement('div');
      viewport.className = 'slider-viewport';

      var track = document.createElement('div');
      track.className = 'slider-track';

      var isVelvetShelf = shelfIdx % 2 === 1;

      shelf.slides.forEach(function (slide, idx) {
        var slideItem = document.createElement('div');
        slideItem.className = 'slide-item';

        var card = document.createElement('article');
        var useVelvet = isVelvetShelf ? (idx % 2 === 0) : (idx % 2 === 1);
        card.className = 'slide-card ' + (useVelvet ? 'slide-velvet' : 'slide-parchment');

        // Meta
        var meta = document.createElement('div');
        meta.className = 'slide-meta';

        var stamp = document.createElement('span');
        stamp.className = 'form-stamp form-stamp-' + slide.form;
        stamp.textContent = FORM_META[slide.form].label + ' · ' + FORM_META[slide.form].native;

        var folio = document.createElement('span');
        folio.className = 'folio-num';
        folio.textContent = 'Slide ' + padTwo(idx + 1) + ' of ' + padTwo(shelf.slides.length);

        meta.appendChild(stamp);
        meta.appendChild(folio);
        card.appendChild(meta);

        // Body
        var bodyWrap = document.createElement('div');
        bodyWrap.className = 'slide-body-wrap';

        if (slide.title) {
          var h3 = document.createElement('h3');
          h3.className = 'slide-title';
          applyScriptClass(h3, slide.title);
          h3.textContent = slide.title;
          bodyWrap.appendChild(h3);
        }

        var verse = document.createElement('p');
        verse.className = 'slide-verse';
        applyScriptClass(verse, slide.body);
        verse.textContent = slide.body;
        bodyWrap.appendChild(verse);
        card.appendChild(bodyWrap);

        // Footer Row (Author + Wah / Read / Copy)
        var foot = document.createElement('div');
        foot.className = 'slide-foot';

        var author = document.createElement('span');
        author.className = 'slide-author';
        author.textContent = '— ' + slide.author;

        var actions = document.createElement('div');
        actions.className = 'slide-actions';

        var liked = wahIds.indexOf(slide.id) !== -1;
        var wahBtn = document.createElement('button');
        wahBtn.type = 'button';
        wahBtn.className = 'act-btn';
        wahBtn.setAttribute('aria-pressed', liked ? 'true' : 'false');

        function renderWahBtn() {
          var isNowLiked = wahIds.indexOf(slide.id) !== -1;
          wahBtn.setAttribute('aria-pressed', isNowLiked ? 'true' : 'false');
          wahBtn.textContent = (isNowLiked ? '✦ Wah · ' : '✧ Wah · ') + slide.wah;
        }
        renderWahBtn();

        wahBtn.addEventListener('click', function () {
          var pos = wahIds.indexOf(slide.id);
          if (pos === -1) {
            wahIds.push(slide.id);
            slide.wah += 1;
            spawnWahFloat(wahBtn);
          } else {
            wahIds.splice(pos, 1);
            slide.wah = Math.max(0, slide.wah - 1);
          }
          saveWah();
          renderWahBtn();
        });

        var readBtn = document.createElement('button');
        readBtn.type = 'button';
        readBtn.className = 'act-btn';
        readBtn.textContent = 'Read';
        readBtn.addEventListener('click', function () {
          openMehfilWithList(shelf.slides, idx);
        });

        var copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'act-btn';
        copyBtn.textContent = 'Copy';
        copyBtn.addEventListener('click', function () {
          var formatted = (slide.title ? slide.title + '\n\n' : '') +
            slide.body + '\n— ' + slide.author + '\n' + buildWorkShareUrl(slide);
          copyText(formatted, copyBtn);
        });

        var shareBtn = document.createElement('button');
        shareBtn.type = 'button';
        shareBtn.className = 'act-btn';
        shareBtn.textContent = 'Share';
        shareBtn.addEventListener('click', function () {
          shareWorkItem(slide, shareBtn);
        });

        actions.appendChild(wahBtn);
        actions.appendChild(readBtn);
        actions.appendChild(copyBtn);
        actions.appendChild(shareBtn);

        foot.appendChild(author);
        foot.appendChild(actions);
        card.appendChild(foot);

        slideItem.appendChild(card);
        track.appendChild(slideItem);
      });

      viewport.appendChild(track);
      section.appendChild(viewport);

      // Pagination Dots + Link to Page 2 (Diwan)
      var footerRow = document.createElement('div');
      footerRow.className = 'slider-footer';

      var dotsWrap = document.createElement('div');
      dotsWrap.className = 'slider-dots';
      dotsWrap.setAttribute('role', 'tablist');
      dotsWrap.setAttribute('aria-label', shelf.title + ' slides');

      var dotBtns = shelf.slides.map(function (_, idx) {
        var dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'slider-dot';
        dot.setAttribute('role', 'tab');
        dot.setAttribute('aria-label', 'Go to slide ' + (idx + 1));
        dot.setAttribute('aria-selected', idx === 0 ? 'true' : 'false');
        dotsWrap.appendChild(dot);
        return dot;
      });

      var allLink = document.createElement('a');
      allLink.className = 'slider-all-link';
      allLink.href = shelf.formFilter === 'all'
        ? 'diwan.html'
        : 'diwan.html?form=' + shelf.formFilter;
      allLink.textContent = 'Explore more in Diwan →';

      footerRow.appendChild(dotsWrap);
      footerRow.appendChild(allLink);
      section.appendChild(footerRow);

      container.appendChild(section);

      // Carousel Controller State
      var current = 0;
      var total = shelf.slides.length;
      var paused = false;
      var autoTimer = null;

      function goTo(index) {
        current = (index + total) % total;
        track.style.transform = 'translateX(-' + (current * 100) + '%)';
        counter.textContent = padTwo(current + 1) + ' / ' + padTwo(total);
        dotBtns.forEach(function (dot, i) {
          dot.setAttribute('aria-selected', i === current ? 'true' : 'false');
        });
      }

      prevBtn.addEventListener('click', function () { goTo(current - 1); });
      nextBtn.addEventListener('click', function () { goTo(current + 1); });
      dotBtns.forEach(function (dot, i) {
        dot.addEventListener('click', function () { goTo(i); });
      });

      // Touch Swipe Support (ignores vertical scrolling)
      var touchStartX = 0;
      var touchStartY = 0;
      viewport.addEventListener('touchstart', function (e) {
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
        paused = true;
      }, { passive: true });
      viewport.addEventListener('touchend', function (e) {
        var deltaX = e.changedTouches[0].clientX - touchStartX;
        var deltaY = e.changedTouches[0].clientY - touchStartY;
        if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > 40) {
          goTo(deltaX < 0 ? current + 1 : current - 1);
        }
        paused = false;
      }, { passive: true });

      section.addEventListener('mouseenter', function () { paused = true; });
      section.addEventListener('mouseleave', function () { paused = false; });
      section.addEventListener('focusin', function () { paused = true; });
      section.addEventListener('focusout', function () { paused = false; });

      // Staggered Gentle Auto-Slide
      if (!REDUCED_MOTION) {
        autoTimer = setInterval(function () {
          if (!paused && !document.hidden) {
            goTo(current + 1);
          }
        }, 6200 + shelfIdx * 1100);
        showcaseTimers.push(autoTimer);
      }
    });
  }

  // ------------------------------------------------------------------------
  // 9. Page 2 (DIWAN) — Full Searchable & Filterable Anthology
  // ------------------------------------------------------------------------
  var feedEl = document.getElementById('posts-feed');
  if (feedEl) {
    initDiwanPage(feedEl);
  }

  function initDiwanPage(feedContainer) {
    var activeFilter = 'all';
    var activeWriter = null;
    var searchQuery = '';
    var confirmingDeleteId = null;
    var currentVisible = [];

    var activePoetDossiers = [];
    var activePoetTab = 'all';
    var selectedDetail = null;
    var poetRequestSeq = 0;
    var detailRequestSeq = 0;
    var searchDebounceTimer = null;
    var feedPagination = { total: posts.length, limit: 20, offset: 0, hasMore: false };
    var remoteWorksLoaded = 0;
    var isLoadingMoreWorks = false;

    var feedHeaderEl = document.getElementById('feed-header');
    var floralBadgeEl = document.getElementById('search-floral-badge');
    var searchEl = document.getElementById('feed-search');
    var writerBarEl = document.getElementById('active-writer-bar');
    var writerNameEl = document.getElementById('active-writer-name');
    var clearWriterBtn = document.getElementById('clear-writer-filter');
    var poetStageEl = document.getElementById('poet-dossier-stage');
    var loadMoreWrapEl = document.getElementById('feed-load-more-wrap');
    var loadMoreBtnEl = document.getElementById('feed-load-more-btn');

    var FLORAL_MOODS = {
      all: '✦ Pressed Botanical Archive · All Independent Voices',
      ghazal: '❀ Crimson Hibiscus · Ghazal Anthology',
      nazm: '✿ Ivory Jasmine & Lotus Leaf · Nazm Anthology',
      shayari: '✾ Golden Marigold · Shayari Anthology'
    };

    function updateSearchFloralMood() {
      if (!feedHeaderEl) return;
      var moodKey = activeFilter;
      if (searchQuery) {
        // Dynamically rotate botanical flower mood as the reader searches
        var formsCycle = ['ghazal', 'shayari', 'nazm'];
        if (searchQuery.indexOf('ghazal') !== -1 || searchQuery.indexOf('ग़ज़ल') !== -1) {
          moodKey = 'ghazal';
        } else if (searchQuery.indexOf('nazm') !== -1 || searchQuery.indexOf('नज़्म') !== -1) {
          moodKey = 'nazm';
        } else if (searchQuery.indexOf('shayari') !== -1 || searchQuery.indexOf('शायरी') !== -1) {
          moodKey = 'shayari';
        } else {
          moodKey = formsCycle[searchQuery.length % formsCycle.length];
        }
      }
      feedHeaderEl.setAttribute('data-floral', moodKey);
      if (floralBadgeEl) {
        floralBadgeEl.textContent = searchQuery
          ? FLORAL_MOODS[moodKey] + ' · Searching “' + searchQuery + '”'
          : FLORAL_MOODS[moodKey];
      }
    }

    function updateFilterCounts() {
      var counts = { all: posts.length, ghazal: 0, shayari: 0, nazm: 0 };
      posts.forEach(function (p) {
        if (counts[p.form] !== undefined) counts[p.form]++;
      });

      document.getElementById('count-all').textContent = counts.all;
      document.getElementById('count-ghazal').textContent = counts.ghazal;
      document.getElementById('count-shayari').textContent = counts.shayari;
      document.getElementById('count-nazm').textContent = counts.nazm;
    }

    function hidePoetStage() {
      activePoetDossiers = [];
      activePoetTab = 'all';
      selectedDetail = null;
      document.body.classList.remove('is-poet-page');
      if (poetStageEl) {
        poetStageEl.hidden = true;
        poetStageEl.innerHTML = '';
      }
      feedContainer.hidden = false;
    }

    function openWritingDetail(poet, writingIndex) {
      if (!poet || !poet.writings || !poet.writings[writingIndex]) return;
      var writingMeta = poet.writings[writingIndex];
      var myDetailSeq = ++detailRequestSeq;

      selectedDetail = {
        poet: poet,
        writingIndex: writingIndex,
        writingMeta: writingMeta,
        workDetail: null,
        loading: true,
        error: null
      };
      renderPoetStage();

      fetchWorkDetail(writingMeta.id)
        .then(function (res) {
          if (myDetailSeq !== detailRequestSeq || !selectedDetail) return;
          selectedDetail.workDetail = res.work;
          selectedDetail.loading = false;
          syncWorkPageMetadata(res.work, true);
          renderPoetStage();
          if (poetStageEl) {
            poetStageEl.scrollIntoView({ behavior: REDUCED_MOTION ? 'auto' : 'smooth', block: 'start' });
          }
        })
        .catch(function () {
          if (myDetailSeq !== detailRequestSeq || !selectedDetail) return;
          selectedDetail.loading = false;
          selectedDetail.error = 'Could not load this writing right now. Please try again.';
          renderPoetStage();
        });
    }

    function syncWorkPageMetadata(work, pushUrl) {
      if (!work) return;
      var sharePath = buildWorkSharePath(work);
      var shareUrl = buildWorkShareUrl(work);
      var formLabel = FORM_META[work.form] ? FORM_META[work.form].label : work.form;
      document.title = (work.title || 'Verse') + ' — ' + work.author + ' (' + formLabel + ') | lafzon';
      var canonicalEl = document.querySelector('link[rel="canonical"]');
      if (canonicalEl) canonicalEl.setAttribute('href', shareUrl);
      if (pushUrl && CAN_USE_API && window.history && typeof window.history.pushState === 'function') {
        try {
          window.history.pushState({ lafzonWork: work.id }, '', encodeURI(sharePath));
        } catch (e) {}
      }
    }

    function resetDiwanUrl(writerRef) {
      document.title = 'The Diwan — Browse Independent Writers\' Ghazal, Shayari & Nazm | lafzon';
      var canonicalEl = document.querySelector('link[rel="canonical"]');
      if (canonicalEl) canonicalEl.setAttribute('href', CANONICAL_ORIGIN + '/diwan');
      if (CAN_USE_API && window.history && typeof window.history.pushState === 'function') {
        try {
          var nextUrl = writerRef ? '/diwan?writer=' + encodeURIComponent(writerRef) : '/diwan';
          window.history.pushState({}, '', nextUrl);
        } catch (e) {}
      }
    }

    function createPoetDossierCard(poet) {
      var card = document.createElement('section');
      card.className = 'poet-dossier-card surface-velvet ornate-frame';
      card.setAttribute('aria-label', 'Poet dossier for ' + poet.pen_name);

      ['tl', 'tr', 'bl', 'br'].forEach(function (pos) {
        var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('class', 'motif-corner motif-' + pos);
        svg.setAttribute('aria-hidden', 'true');
        var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
        use.setAttribute('href', '#mughal-corner');
        svg.appendChild(use);
        card.appendChild(svg);
      });

      // Poet Identity Header: Image + Name + Description
      var header = document.createElement('div');
      header.className = 'poet-dossier-head';

      header.appendChild(createPoetPortraitEl(poet, 'poet-portrait-lg'));

      var meta = document.createElement('div');
      meta.className = 'poet-dossier-meta';

      var nameRow = document.createElement('div');
      nameRow.className = 'poet-dossier-name-row';

      var nameEl = document.createElement('h2');
      nameEl.className = 'poet-dossier-name';
      nameEl.textContent = poet.pen_name;
      nameRow.appendChild(nameEl);

      if (poet.is_verified) {
        var badge = document.createElement('span');
        badge.className = 'poet-verified-badge';
        badge.textContent = '✦ Renowned Voice';
        nameRow.appendChild(badge);
      }

      meta.appendChild(nameRow);

      if (poet.username) {
        var handle = document.createElement('p');
        handle.className = 'poet-dossier-handle';
        handle.textContent = '@' + poet.username;
        meta.appendChild(handle);
      }

      var bioEl = document.createElement('p');
      bioEl.className = 'poet-dossier-bio';
      bioEl.textContent = poet.bio || 'Independent poet sharing original Ghazal, Shayari, and Nazm on lafzon.';
      meta.appendChild(bioEl);

      header.appendChild(meta);
      card.appendChild(header);

      // Writings Index Section (STRICTLY Titles & Metadata — NO Writing Bodies)
      var indexWrap = document.createElement('div');
      indexWrap.className = 'poet-writings-section';

      var indexHead = document.createElement('div');
      indexHead.className = 'poet-writings-head';

      var indexTitle = document.createElement('h3');
      indexTitle.className = 'poet-writings-heading';
      var count = poet.writings ? poet.writings.length : 0;
      indexTitle.textContent = 'Index of Writings (' + count + ')';

      var indexHint = document.createElement('span');
      indexHint.className = 'poet-writings-hint';
      indexHint.textContent = 'Select any title to read in full detail';

      indexHead.appendChild(indexTitle);
      indexHead.appendChild(indexHint);
      indexWrap.appendChild(indexHead);

      if (!poet.writings || poet.writings.length === 0) {
        var emptyIdx = document.createElement('p');
        emptyIdx.className = 'poet-writings-empty';
        emptyIdx.textContent = activeFilter !== 'all'
          ? 'No ' + FORM_META[activeFilter].label + ' writings found for ' + poet.pen_name + '. Try “All” to see every work.'
          : 'No published writings found for ' + poet.pen_name + ' yet.';
        indexWrap.appendChild(emptyIdx);
      } else {
        var list = document.createElement('ol');
        list.className = 'poet-writings-list';

        poet.writings.forEach(function (writing, idx) {
          var li = document.createElement('li');
          li.className = 'poet-writing-item';

          var rowBtn = document.createElement('button');
          rowBtn.type = 'button';
          rowBtn.className = 'poet-writing-row';
          rowBtn.setAttribute('aria-label', 'Read ' + (writing.title || 'Untitled Verse') + ' in detail');

          var left = document.createElement('span');
          left.className = 'poet-writing-row-left';

          var num = document.createElement('span');
          num.className = 'poet-writing-num';
          num.textContent = padTwo(idx + 1);

          var titleSpan = document.createElement('span');
          titleSpan.className = 'poet-writing-title';
          applyScriptClass(titleSpan, writing.title || '');
          titleSpan.textContent = writing.title || 'Untitled Verse';

          left.appendChild(num);
          left.appendChild(titleSpan);

          var right = document.createElement('span');
          right.className = 'poet-writing-row-right';

          var formKey = ALLOWED_FORMS.indexOf(writing.form_code) !== -1 ? writing.form_code : 'shayari';
          var formPill = document.createElement('span');
          formPill.className = 'form-stamp form-stamp-' + formKey;
          formPill.textContent = FORM_META[formKey].label;

          var wahSpan = document.createElement('span');
          wahSpan.className = 'poet-writing-wah';
          wahSpan.textContent = '✦ ' + (writing.wah_count || 0);

          var cue = document.createElement('span');
          cue.className = 'poet-writing-cta';
          cue.textContent = 'Read →';

          right.appendChild(formPill);
          right.appendChild(wahSpan);
          right.appendChild(cue);

          rowBtn.appendChild(left);
          rowBtn.appendChild(right);
          rowBtn.addEventListener('click', function () {
            openWritingDetail(poet, idx);
          });

          li.appendChild(rowBtn);
          list.appendChild(li);
        });

        indexWrap.appendChild(list);
      }

      card.appendChild(indexWrap);
      return card;
    }

    function renderWritingDetailView() {
      var detail = selectedDetail;
      var poet = detail.poet;
      var total = poet.writings.length;
      var idx = detail.writingIndex;

      var wrap = document.createElement('div');
      wrap.className = 'poet-detail-view';

      // Top Navigation Bar
      var navBar = document.createElement('div');
      navBar.className = 'poet-detail-nav';

      var backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'poet-back-btn';
      backBtn.textContent = '← Back to ' + poet.pen_name + '’s writings';
      backBtn.addEventListener('click', function () {
        selectedDetail = null;
        resetDiwanUrl(poet.username || poet.pen_name);
        renderPoetStage();
      });

      var pager = document.createElement('div');
      pager.className = 'poet-detail-pager';

      var prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'act-btn';
      prevBtn.textContent = '← Prev';
      prevBtn.disabled = idx <= 0;
      prevBtn.addEventListener('click', function () {
        if (idx > 0) openWritingDetail(poet, idx - 1);
      });

      var countEl = document.createElement('span');
      countEl.className = 'poet-detail-counter';
      countEl.textContent = padTwo(idx + 1) + ' / ' + padTwo(total);

      var nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'act-btn';
      nextBtn.textContent = 'Next →';
      nextBtn.disabled = idx >= total - 1;
      nextBtn.addEventListener('click', function () {
        if (idx < total - 1) openWritingDetail(poet, idx + 1);
      });

      pager.appendChild(prevBtn);
      pager.appendChild(countEl);
      pager.appendChild(nextBtn);

      navBar.appendChild(backBtn);
      navBar.appendChild(pager);
      wrap.appendChild(navBar);

      // Compact Poet Strip
      var poetStrip = document.createElement('div');
      poetStrip.className = 'poet-detail-strip';
      poetStrip.appendChild(createPoetPortraitEl(poet, 'poet-portrait-sm'));

      var stripInfo = document.createElement('div');
      stripInfo.className = 'poet-detail-strip-info';
      var stripName = document.createElement('strong');
      stripName.textContent = poet.pen_name;
      var stripBio = document.createElement('span');
      stripBio.textContent = poet.bio || 'Independent Voice on lafzon';
      stripInfo.appendChild(stripName);
      stripInfo.appendChild(stripBio);
      poetStrip.appendChild(stripInfo);
      wrap.appendChild(poetStrip);

      // Loading or Error state
      if (detail.loading) {
        var loadingBox = document.createElement('div');
        loadingBox.className = 'poet-detail-folio surface-parchment ornate-frame poet-detail-loading';
        loadingBox.textContent = 'Opening folio…';
        wrap.appendChild(loadingBox);
        return wrap;
      }

      if (detail.error || !detail.workDetail) {
        var errBox = document.createElement('div');
        errBox.className = 'empty-state';
        var errP = document.createElement('p');
        errP.textContent = detail.error || 'This writing could not be opened.';
        errBox.appendChild(errP);
        wrap.appendChild(errBox);
        return wrap;
      }

      var work = detail.workDetail;
      var formKey = ALLOWED_FORMS.indexOf(work.form) !== -1 ? work.form : 'shayari';

      // Full Editorial Reading Folio
      var folio = document.createElement('article');
      folio.className = 'post folio-parchment is-visible poet-detail-folio';

      var meta = document.createElement('div');
      meta.className = 'post-meta';

      var metaLeft = document.createElement('div');
      metaLeft.className = 'post-meta-left';

      var stamp = document.createElement('span');
      stamp.className = 'form-stamp form-stamp-' + formKey;
      stamp.textContent = FORM_META[formKey].label + ' · ' + FORM_META[formKey].native;
      metaLeft.appendChild(stamp);

      if (work.views > 0) {
        var viewsEl = document.createElement('span');
        viewsEl.className = 'folio-num';
        viewsEl.textContent = work.views + ' reads';
        metaLeft.appendChild(viewsEl);
      }

      var time = document.createElement('time');
      time.className = 'post-time';
      time.dateTime = new Date(work.createdAt).toISOString();
      time.textContent = timeAgo(work.createdAt);

      meta.appendChild(metaLeft);
      meta.appendChild(time);
      folio.appendChild(meta);

      if (work.title) {
        var h2 = document.createElement('h2');
        h2.className = 'post-title poet-detail-title';
        applyScriptClass(h2, work.title);
        h2.textContent = work.title;
        folio.appendChild(h2);
      }

      var body = document.createElement('p');
      body.className = 'post-body poet-detail-body';
      applyScriptClass(body, work.body);
      body.textContent = work.body;
      folio.appendChild(body);

      var sigRow = document.createElement('div');
      sigRow.className = 'post-signature-row';
      var sigText = document.createElement('span');
      sigText.className = 'poet-detail-signature';
      sigText.textContent = '— ' + work.author;
      sigRow.appendChild(sigText);
      folio.appendChild(sigRow);

      var actions = document.createElement('div');
      actions.className = 'post-actions';

      var actionsLeft = document.createElement('div');
      actionsLeft.className = 'post-actions-left';

      var wahBtn = document.createElement('button');
      wahBtn.type = 'button';
      wahBtn.className = 'act-btn';

      function syncDetailWahBtn() {
        var isLiked = wahIds.indexOf(work.id) !== -1;
        wahBtn.setAttribute('aria-pressed', isLiked ? 'true' : 'false');
        wahBtn.textContent = (isLiked ? '✦ Wah · ' : '✧ Wah · ') + (work.wah || 0);
      }
      syncDetailWahBtn();

      wahBtn.addEventListener('click', function () {
        var pos = wahIds.indexOf(work.id);
        if (pos === -1) {
          wahIds.push(work.id);
          work.wah = (work.wah || 0) + 1;
          spawnWahFloat(wahBtn);
        } else {
          wahIds.splice(pos, 1);
          work.wah = Math.max(0, (work.wah || 0) - 1);
        }
        detail.writingMeta.wah_count = work.wah;
        var localPost = posts.find(function (p) { return p.id === work.id; });
        if (localPost) {
          localPost.wah = work.wah;
          savePosts();
        }
        saveWah();
        syncDetailWahBtn();
      });

      var silenceBtn = document.createElement('button');
      silenceBtn.type = 'button';
      silenceBtn.className = 'act-btn';
      silenceBtn.textContent = 'Read in silence';
      silenceBtn.addEventListener('click', function () {
        openMehfilWithList([work], 0);
      });

      var copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'act-btn';
      copyBtn.textContent = 'Copy';
      copyBtn.addEventListener('click', function () {
        var formatted = (work.title ? work.title + '\n\n' : '') +
          work.body + '\n— ' + work.author + '\n' + buildWorkShareUrl(work);
        copyText(formatted, copyBtn);
      });

      var shareBtn = document.createElement('button');
      shareBtn.type = 'button';
      shareBtn.className = 'act-btn act-share-btn';
      shareBtn.textContent = 'Share';
      shareBtn.addEventListener('click', function () {
        shareWorkItem(work, shareBtn);
      });

      actionsLeft.appendChild(wahBtn);
      actionsLeft.appendChild(silenceBtn);
      actionsLeft.appendChild(copyBtn);
      actionsLeft.appendChild(shareBtn);
      actions.appendChild(actionsLeft);
      folio.appendChild(actions);

      var permalinkBar = document.createElement('div');
      permalinkBar.className = 'poet-permalink-bar';
      var permalinkLabel = document.createElement('span');
      permalinkLabel.className = 'poet-permalink-label';
      permalinkLabel.textContent = 'Unique URL';
      var permalinkCode = document.createElement('code');
      permalinkCode.className = 'poet-permalink-url';
      permalinkCode.textContent = buildWorkShareUrl(work);
      permalinkBar.appendChild(permalinkLabel);
      permalinkBar.appendChild(permalinkCode);
      folio.appendChild(permalinkBar);

      wrap.appendChild(folio);
      return wrap;
    }

    function isOwnPoetProfile(poet) {
      var prof = activeAuthSession && activeAuthSession.profile;
      if (!prof || !poet) return false;
      if (prof.id && poet.id && prof.id === poet.id) return true;
      var pKey = normalizeHandleKey(prof.username);
      var tKey = normalizeHandleKey(poet.username || poet.pen_name);
      return Boolean(pKey && tKey && pKey === tKey);
    }

    function mergeOwnerLocalWorksIntoPoet(poet) {
      if (!poet) return poet;
      var list = Array.isArray(poet.writings) ? poet.writings.slice() : [];
      if (isOwnPoetProfile(poet)) {
        var seenIds = {};
        var seenTitles = {};
        list.forEach(function (w) {
          if (w.id) seenIds[w.id] = true;
          if (w.title) seenTitles[String(w.title).trim().toLowerCase()] = true;
        });
        posts.forEach(function (p) {
          if (!p || !p.owned) return;
          var tKey = String(p.title || '').trim().toLowerCase();
          if (seenIds[p.id] || (tKey && seenTitles[tKey])) return;
          seenIds[p.id] = true;
          if (tKey) seenTitles[tKey] = true;
          var firstLine = (p.body || '').split('\n')[0];
          list.push({
            id: p.id,
            title: p.title || firstLine || 'Untitled Verse',
            form_code: p.form,
            form_label: (FORM_META[p.form] && FORM_META[p.form].label) || p.form,
            script_code: detectScript(p.body),
            wah_count: typeof p.wah === 'number' ? p.wah : 0,
            views_count: 0,
            created_at: new Date(p.createdAt || Date.now()).toISOString()
          });
        });
      }
      var counts = computePoetFormCounts(list);
      poet.writings = list;
      poet.counts = counts;
      poet.writings_count = list.length;
      return poet;
    }

    function buildRekhtaRowsGroup(poet, groupTitle, groupCount, groupItems) {
      var section = document.createElement('section');
      section.className = 'rk-group';

      var head = document.createElement('div');
      head.className = 'rk-group-head';
      var heading = document.createElement('h3');
      heading.className = 'rk-group-title';
      heading.textContent = groupTitle;
      var countBadge = document.createElement('span');
      countBadge.className = 'rk-group-count';
      countBadge.textContent = String(groupCount);
      head.appendChild(heading);
      head.appendChild(countBadge);
      section.appendChild(head);

      var list = document.createElement('ol');
      list.className = 'rk-list';

      groupItems.forEach(function (writing) {
        var idxInPoet = poet.writings.indexOf(writing);
        if (idxInPoet === -1) idxInPoet = 0;

        var li = document.createElement('li');
        li.className = 'rk-item';

        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'rk-row';
        btn.setAttribute('aria-label', 'Read ' + (writing.title || 'Untitled Verse') + ' in full detail');

        var left = document.createElement('span');
        left.className = 'rk-row-left';

        var mark = document.createElement('span');
        mark.className = 'rk-row-mark';
        mark.setAttribute('aria-hidden', 'true');
        mark.textContent = '✦';

        var titleSpan = document.createElement('span');
        titleSpan.className = 'rk-row-title';
        applyScriptClass(titleSpan, writing.title || '');
        titleSpan.textContent = writing.title || 'Untitled Verse';

        left.appendChild(mark);
        left.appendChild(titleSpan);

        var right = document.createElement('span');
        right.className = 'rk-row-right';

        var wahSpan = document.createElement('span');
        wahSpan.className = 'rk-row-wah';
        wahSpan.textContent = '✧ ' + (writing.wah_count || 0);

        var cta = document.createElement('span');
        cta.className = 'rk-row-cta';
        cta.textContent = 'Read →';

        right.appendChild(wahSpan);
        right.appendChild(cta);

        btn.appendChild(left);
        btn.appendChild(right);
        btn.addEventListener('click', function () {
          openWritingDetail(poet, idxInPoet);
        });

        li.appendChild(btn);
        list.appendChild(li);
      });

      section.appendChild(list);
      return section;
    }

    function renderRekhtaPoetPage(poet) {
      var counts = poet.counts || computePoetFormCounts(poet.writings);
      var isOwner = isOwnPoetProfile(poet);
      var wrap = document.createElement('div');
      wrap.className = 'rk-page';

      // 1. Atmospheric Rekhta-Style Poet Hero Banner
      var hero = document.createElement('section');
      hero.className = 'rk-hero';
      hero.setAttribute('aria-label', poet.pen_name + ' profile banner');

      var heroBg = document.createElement('div');
      heroBg.className = 'rk-hero-bg';
      heroBg.setAttribute('aria-hidden', 'true');
      hero.appendChild(heroBg);

      var heroInner = document.createElement('div');
      heroInner.className = 'rk-hero-inner';
      heroInner.appendChild(createPoetPortraitEl(poet, 'poet-portrait-xl'));

      var heroCopy = document.createElement('div');
      heroCopy.className = 'rk-hero-copy';

      var titleRow = document.createElement('div');
      titleRow.className = 'rk-hero-title-row';

      var h1 = document.createElement('h1');
      h1.className = 'rk-hero-name';
      h1.textContent = poet.pen_name || poet.username || 'Writer';
      titleRow.appendChild(h1);

      if (poet.is_verified) {
        var vBadge = document.createElement('span');
        vBadge.className = 'poet-verified-badge';
        vBadge.textContent = '✦ Verified';
        titleRow.appendChild(vBadge);
      }

      var shareProfBtn = document.createElement('button');
      shareProfBtn.type = 'button';
      shareProfBtn.className = 'rk-icon-btn';
      shareProfBtn.setAttribute('aria-label', 'Copy link to ' + (poet.pen_name || 'poet') + ' page');
      shareProfBtn.title = 'Share poet page';
      shareProfBtn.textContent = '↗ Share';
      shareProfBtn.addEventListener('click', function () {
        var profUrl = CANONICAL_ORIGIN + '/diwan?writer=' + encodeURIComponent(poet.username || poet.pen_name);
        copyText(profUrl, shareProfBtn);
      });
      titleRow.appendChild(shareProfBtn);

      if (isOwner && global.LAFZON_SIDEBAR && typeof global.LAFZON_SIDEBAR.mountProfileSidebar === 'function') {
        var editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'rk-edit-btn';
        editBtn.textContent = 'Edit Profile';
        editBtn.addEventListener('click', function () {
          var trigger = document.getElementById('open-profile-drawer');
          if (trigger) trigger.click();
        });
        titleRow.appendChild(editBtn);
      }

      heroCopy.appendChild(titleRow);

      var metaLine = document.createElement('p');
      metaLine.className = 'rk-hero-meta';
      var metaParts = [];
      if (poet.username) metaParts.push('@' + poet.username);
      var joinedStr = formatJoinDate(poet.created_at);
      if (joinedStr) metaParts.push('Joined ' + joinedStr);
      metaParts.push(counts.all + (counts.all === 1 ? ' Writing' : ' Writings'));
      metaLine.textContent = metaParts.join('  ·  ');
      heroCopy.appendChild(metaLine);

      var bioEl = document.createElement('p');
      bioEl.className = 'rk-hero-bio';
      bioEl.textContent = poet.bio || 'Independent voice on lafzon sharing Ghazal, Shayari, and Nazm.';
      heroCopy.appendChild(bioEl);

      heroInner.appendChild(heroCopy);
      hero.appendChild(heroInner);
      wrap.appendChild(hero);

      // 2. Rekhta Horizontal Underline Tabs Bar (Strictly THIS Poet's Counts)
      var tabsBar = document.createElement('nav');
      tabsBar.className = 'rk-tabs';
      tabsBar.setAttribute('aria-label', poet.pen_name + ' sections');

      var tabDefs = [
        { id: 'all', label: 'ALL', count: counts.all },
        { id: 'profile', label: 'PROFILE', count: null },
        { id: 'ghazal', label: 'GHAZAL', count: counts.ghazal },
        { id: 'shayari', label: 'SHER', count: counts.shayari },
        { id: 'nazm', label: 'NAZM', count: counts.nazm }
      ];

      tabDefs.forEach(function (def) {
        var tabBtn = document.createElement('button');
        tabBtn.type = 'button';
        tabBtn.className = 'rk-tab' + (activePoetTab === def.id ? ' is-active' : '');
        tabBtn.setAttribute('aria-pressed', activePoetTab === def.id ? 'true' : 'false');

        var lbl = document.createElement('span');
        lbl.textContent = def.label;
        tabBtn.appendChild(lbl);

        if (def.count !== null) {
          var num = document.createElement('span');
          num.className = 'rk-tab-count';
          num.textContent = String(def.count);
          tabBtn.appendChild(num);
        }

        tabBtn.addEventListener('click', function () {
          activePoetTab = def.id;
          renderPoetStage();
        });
        tabsBar.appendChild(tabBtn);
      });

      wrap.appendChild(tabsBar);

      // 3. Two-Column Rekhta Body Grid (Main Content + Index of Poets Rail)
      var grid = document.createElement('div');
      grid.className = 'rk-grid';

      var main = document.createElement('div');
      main.className = 'rk-main';

      var mainHeading = document.createElement('h2');
      mainHeading.className = 'rk-main-heading';
      mainHeading.textContent = poet.pen_name || poet.username || 'Writer';
      main.appendChild(mainHeading);

      var headingRule = document.createElement('span');
      headingRule.className = 'rk-heading-rule';
      headingRule.setAttribute('aria-hidden', 'true');
      main.appendChild(headingRule);

      if (activePoetTab === 'profile') {
        var profCard = document.createElement('div');
        profCard.className = 'rk-profile-card';

        var profBio = document.createElement('p');
        profBio.className = 'rk-profile-bio';
        profBio.textContent = poet.bio || 'No bio has been inscribed yet.';
        profCard.appendChild(profBio);

        var statsGrid = document.createElement('div');
        statsGrid.className = 'rk-stats-grid';
        [
          { label: 'Total Writings', val: counts.all },
          { label: 'Ghazals', val: counts.ghazal },
          { label: 'Shers', val: counts.shayari },
          { label: 'Nazms', val: counts.nazm }
        ].forEach(function (st) {
          var box = document.createElement('div');
          box.className = 'rk-stat-box';
          var valEl = document.createElement('span');
          valEl.className = 'rk-stat-val';
          valEl.textContent = String(st.val);
          var lblEl = document.createElement('span');
          lblEl.className = 'rk-stat-lbl';
          lblEl.textContent = st.label;
          box.appendChild(valEl);
          box.appendChild(lblEl);
          statsGrid.appendChild(box);
        });
        profCard.appendChild(statsGrid);

        if (isOwner) {
          var ownerActions = document.createElement('div');
          ownerActions.className = 'rk-owner-actions';

          var writeBtn = document.createElement('button');
          writeBtn.type = 'button';
          writeBtn.className = 'btn-crimson';
          writeBtn.textContent = 'Write a New Verse';
          writeBtn.addEventListener('click', function () { openLetterbox(null); });
          ownerActions.appendChild(writeBtn);

          var studioBtn = document.createElement('button');
          studioBtn.type = 'button';
          studioBtn.className = 'rk-edit-btn';
          studioBtn.textContent = 'Edit Photo / Handle / Bio';
          studioBtn.addEventListener('click', function () {
            var trigger = document.getElementById('open-profile-drawer');
            if (trigger) trigger.click();
          });
          ownerActions.appendChild(studioBtn);

          profCard.appendChild(ownerActions);
        }

        main.appendChild(profCard);
      } else {
        var formSections = [
          { code: 'ghazal', label: 'GHAZAL' },
          { code: 'shayari', label: 'SHER' },
          { code: 'nazm', label: 'NAZM' }
        ];
        var renderedAny = false;

        formSections.forEach(function (fs) {
          if (activePoetTab !== 'all' && activePoetTab !== fs.code) return;
          var items = (poet.writings || []).filter(function (w) { return w.form_code === fs.code; });
          if (items.length === 0) return;
          renderedAny = true;
          main.appendChild(buildRekhtaRowsGroup(poet, fs.label, items.length, items));
        });

        if (!renderedAny) {
          var emptyBox = document.createElement('div');
          emptyBox.className = 'rk-empty';
          var emptyP = document.createElement('p');
          emptyP.textContent = activePoetTab === 'all'
            ? (isOwner
                ? 'Your folio is quiet for now. Inscribe your first Ghazal, Sher, or Nazm to see it here.'
                : (poet.pen_name || 'This poet') + ' has not published any writings yet.')
            : 'No ' + activePoetTab.toUpperCase() + ' writings published by ' + (poet.pen_name || 'this poet') + ' yet.';
          emptyBox.appendChild(emptyP);

          if (isOwner) {
            var ctaBtn = document.createElement('button');
            ctaBtn.type = 'button';
            ctaBtn.className = 'btn-crimson';
            ctaBtn.textContent = 'Inscribe your first verse';
            ctaBtn.addEventListener('click', function () {
              openLetterbox(activePoetTab === 'all' ? null : activePoetTab);
            });
            emptyBox.appendChild(ctaBtn);
          }

          main.appendChild(emptyBox);
        }
      }

      grid.appendChild(main);

      // Right Rail: Return to Full Diwan + Index of Poets
      var rail = document.createElement('aside');
      rail.className = 'rk-rail';
      rail.setAttribute('aria-label', 'Index of poets');

      var backAllBtn = document.createElement('button');
      backAllBtn.type = 'button';
      backAllBtn.className = 'rk-rail-back';
      backAllBtn.textContent = '← Return to Full Diwan';
      backAllBtn.addEventListener('click', function () {
        activeWriter = null;
        searchQuery = '';
        if (searchEl) searchEl.value = '';
        hidePoetStage();
        resetDiwanUrl(null);
        updateSearchFloralMood();
        renderFeed();
      });
      rail.appendChild(backAllBtn);

      var railCard = document.createElement('div');
      railCard.className = 'rk-rail-card';
      var railHead = document.createElement('p');
      railHead.className = 'rk-rail-title';
      railHead.textContent = 'Index of Poets';
      railCard.appendChild(railHead);

      var railList = document.createElement('ul');
      railList.className = 'rk-rail-list';

      var activeNorm = normalizeHandleKey(poet.username || poet.pen_name);
      var railEntries = POET_PROFILES.slice();
      if (activeAuthSession && activeAuthSession.profile) {
        var myProf = activeAuthSession.profile;
        var hasMe = railEntries.some(function (e) {
          return normalizeHandleKey(e.username) === normalizeHandleKey(myProf.username);
        });
        if (!hasMe) {
          railEntries.unshift({ username: myProf.username, pen_name: myProf.pen_name });
        }
      }

      railEntries.forEach(function (entry) {
        var li = document.createElement('li');
        var a = document.createElement('a');
        var isCurrent = normalizeHandleKey(entry.username) === activeNorm;
        a.className = 'rk-rail-link' + (isCurrent ? ' is-current' : '');
        a.href = 'diwan.html?writer=' + encodeURIComponent(entry.username);
        a.textContent = entry.pen_name;
        li.appendChild(a);
        railList.appendChild(li);
      });

      railCard.appendChild(railList);
      rail.appendChild(railCard);
      grid.appendChild(rail);
      wrap.appendChild(grid);
      return wrap;
    }

    function renderPoetStage() {
      if (!poetStageEl) return;
      poetStageEl.innerHTML = '';
      poetStageEl.hidden = false;
      feedContainer.hidden = true;
      if (loadMoreWrapEl) loadMoreWrapEl.hidden = true;

      if (selectedDetail) {
        document.body.classList.add('is-poet-page');
        poetStageEl.appendChild(renderWritingDetailView());
        updateProgress();
        return;
      }

      if (!activePoetDossiers.length) {
        document.body.classList.add('is-poet-page');
        var empty = document.createElement('div');
        empty.className = 'empty-state';
        var msg = document.createElement('p');
        msg.textContent = 'No poet dossier found for “' + (activeWriter || searchQuery) + '”.';
        empty.appendChild(msg);
        poetStageEl.appendChild(empty);
        return;
      }

      if (activePoetDossiers.length === 1) {
        document.body.classList.add('is-poet-page');
        poetStageEl.appendChild(renderRekhtaPoetPage(activePoetDossiers[0]));
        updateProgress();
        return;
      }

      document.body.classList.remove('is-poet-page');
      var frag = document.createDocumentFragment();
      activePoetDossiers.forEach(function (poet) {
        frag.appendChild(createPoetDossierCard(poet));
      });
      poetStageEl.appendChild(frag);
      updateProgress();
    }

    function activatePoetSearchView(modeOptions) {
      var mySeq = ++poetRequestSeq;
      var formOpt = activeFilter !== 'all' ? activeFilter : null;

      fetchPoetsDossiers({
        username: modeOptions.username || '',
        q: modeOptions.q || '',
        form: formOpt,
        limit: 12
      }).then(function (res) {
        if (mySeq !== poetRequestSeq) return;

        // Explicit ?writer= mode always renders the Rekhta-style dedicated poet page
        if (modeOptions.username) {
          var foundPoets = (res.poets || []).map(mergeOwnerLocalWorksIntoPoet);

          // If signed-in writer navigates to their own handle (even with minor punctuation diff), synthesize cleanly
          if (!foundPoets.length && activeAuthSession && activeAuthSession.profile) {
            var me = activeAuthSession.profile;
            var targetKey = normalizeHandleKey(modeOptions.username);
            if (
              targetKey &&
              (normalizeHandleKey(me.username) === targetKey ||
               normalizeHandleKey(me.pen_name) === targetKey ||
               normalizeHandleKey(me.username).indexOf(targetKey) === 0)
            ) {
              foundPoets = [mergeOwnerLocalWorksIntoPoet({
                id: me.id,
                username: me.username,
                pen_name: me.pen_name,
                avatar_url: me.avatar_url || null,
                bio: me.bio || '',
                is_verified: Boolean(me.is_verified),
                created_at: me.created_at || null,
                writings: []
              })];
            }
          }

          activePoetDossiers = foundPoets;
          activePoetTab = formOpt || 'all';
          selectedDetail = null;
          if (writerBarEl && writerNameEl) {
            writerNameEl.textContent = activePoetDossiers.length === 1
              ? activePoetDossiers[0].pen_name
              : modeOptions.username;
            writerBarEl.hidden = false;
          }
          renderPoetStage();
          return;
        }

        // General search (?q= / search box): if poets match by name, show poet page (1 match) or dossier cards
        if (res.poets && res.poets.length > 0) {
          activePoetDossiers = res.poets.map(mergeOwnerLocalWorksIntoPoet);
          activePoetTab = formOpt || 'all';
          selectedDetail = null;
          if (writerBarEl && writerNameEl) {
            writerNameEl.textContent = res.poets.length === 1
              ? activePoetDossiers[0].pen_name
              : res.poets.length + ' poets matching “' + modeOptions.q + '”';
            writerBarEl.hidden = false;
          }
          renderPoetStage();
        } else {
          // No poet name matched — fall back cleanly to verse/text search in Diwan feed
          hidePoetStage();
          renderFeed();
        }
      });
    }

    function setFilter(next) {
      activeFilter = next;
      confirmingDeleteId = null;
      document.querySelectorAll('.filter-btn').forEach(function (btn) {
        btn.setAttribute('aria-pressed', btn.dataset.filter === next ? 'true' : 'false');
      });
      updateSearchFloralMood();
      if (activeWriter) {
        activatePoetSearchView({ username: activeWriter });
      } else if (searchQuery) {
        activatePoetSearchView({ q: searchQuery });
      } else {
        hidePoetStage();
        renderFeed();
      }
    }

    document.querySelectorAll('.filter-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setFilter(btn.dataset.filter);
      });
    });

    // Read ?q=, ?form=, ?writer=, and ?post= URL parameters
    var targetPostId = null;
    try {
      var params = new URLSearchParams(window.location.search);
      var urlForm = params.get('form');
      if (urlForm && (urlForm === 'all' || ALLOWED_FORMS.indexOf(urlForm) !== -1)) {
        activeFilter = urlForm;
        document.querySelectorAll('.filter-btn').forEach(function (btn) {
          btn.setAttribute('aria-pressed', btn.dataset.filter === activeFilter ? 'true' : 'false');
        });
      }
      var urlWriter = params.get('writer');
      if (urlWriter) {
        activeWriter = urlWriter.trim();
      }
      var urlQuery = params.get('q');
      if (urlQuery && searchEl) {
        searchEl.value = urlQuery;
        searchQuery = urlQuery.trim().toLowerCase();
      }
      var urlPost = params.get('post');
      if (urlPost) {
        targetPostId = urlPost.trim();
      }
    } catch (e) {}

    if (searchEl) {
      searchEl.addEventListener('input', function () {
        searchQuery = searchEl.value.trim().toLowerCase();
        activeWriter = null;
        selectedDetail = null;
        updateSearchFloralMood();
        clearTimeout(searchDebounceTimer);

        if (!searchQuery) {
          hidePoetStage();
          renderFeed();
          return;
        }

        searchDebounceTimer = setTimeout(function () {
          activatePoetSearchView({ q: searchQuery });
        }, 160);
      });
    }

    if (clearWriterBtn) {
      clearWriterBtn.addEventListener('click', function () {
        activeWriter = null;
        searchQuery = '';
        if (searchEl) searchEl.value = '';
        hidePoetStage();
        resetDiwanUrl(null);
        updateSearchFloralMood();
        renderFeed();
      });
    }

    var cardObserver = null;
    if ('IntersectionObserver' in window) {
      cardObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            cardObserver.unobserve(entry.target);
          }
        });
      }, { threshold: 0.08, rootMargin: '0px 0px -24px 0px' });
    }

    function createPostCard(post, index) {
      var isParchment = index % 2 === 0;
      var article = document.createElement('article');
      article.className = 'post ' + (isParchment ? 'folio-parchment' : 'folio-velvet');
      article.dataset.id = post.id;
      article.dataset.form = post.form;
      article.setAttribute('itemscope', '');
      article.setAttribute('itemtype', 'https://schema.org/CreativeWork');

      if (!cardObserver || index < 2) {
        article.classList.add('is-visible');
      }

      var meta = document.createElement('div');
      meta.className = 'post-meta';

      var metaLeft = document.createElement('div');
      metaLeft.className = 'post-meta-left';

      var folioNum = document.createElement('span');
      folioNum.className = 'folio-num';
      folioNum.textContent = 'Folio ' + padTwo(index + 1);

      var stamp = document.createElement('span');
      stamp.className = 'form-stamp form-stamp-' + post.form;
      stamp.setAttribute('itemprop', 'genre');
      stamp.textContent = FORM_META[post.form].label + ' · ' + FORM_META[post.form].native;

      metaLeft.appendChild(folioNum);
      metaLeft.appendChild(stamp);

      var time = document.createElement('time');
      time.className = 'post-time';
      time.dateTime = new Date(post.createdAt).toISOString();
      time.setAttribute('itemprop', 'datePublished');
      time.textContent = timeAgo(post.createdAt);

      meta.appendChild(metaLeft);
      meta.appendChild(time);
      article.appendChild(meta);

      if (post.title) {
        var h3 = document.createElement('h3');
        h3.className = 'post-title';
        h3.setAttribute('itemprop', 'headline');
        applyScriptClass(h3, post.title);
        h3.textContent = post.title;
        article.appendChild(h3);
      }

      var body = document.createElement('p');
      body.className = 'post-body';
      body.setAttribute('itemprop', 'text');
      applyScriptClass(body, post.body);
      body.textContent = post.body;
      article.appendChild(body);

      var sigRow = document.createElement('div');
      sigRow.className = 'post-signature-row';

      var authorBtn = document.createElement('button');
      authorBtn.type = 'button';
      authorBtn.className = 'post-author-btn';
      authorBtn.dataset.writer = post.author;
      authorBtn.title = 'View poet profile and writings by ' + post.author;

      var authorSpan = document.createElement('span');
      authorSpan.setAttribute('itemprop', 'author');
      authorSpan.textContent = '— ' + post.author;
      authorBtn.appendChild(authorSpan);

      if (post.owned) {
        var tag = document.createElement('span');
        tag.className = 'writer-tag';
        tag.textContent = 'Yours';
        authorBtn.appendChild(tag);
      }

      sigRow.appendChild(authorBtn);
      article.appendChild(sigRow);

      var actions = document.createElement('div');
      actions.className = 'post-actions';

      var actionsLeft = document.createElement('div');
      actionsLeft.className = 'post-actions-left';

      var liked = wahIds.indexOf(post.id) !== -1;
      var wahBtn = document.createElement('button');
      wahBtn.type = 'button';
      wahBtn.className = 'act-btn act-wah';
      wahBtn.dataset.id = post.id;
      wahBtn.setAttribute('aria-pressed', liked ? 'true' : 'false');
      wahBtn.textContent = (liked ? '✦ Wah · ' : '✧ Wah · ') + (post.wah || 0);

      var silenceBtn = document.createElement('button');
      silenceBtn.type = 'button';
      silenceBtn.className = 'act-btn act-read';
      silenceBtn.dataset.id = post.id;
      silenceBtn.textContent = 'Read in silence';

      var copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'act-btn act-copy';
      copyBtn.dataset.id = post.id;
      copyBtn.textContent = 'Copy';

      var shareBtn = document.createElement('button');
      shareBtn.type = 'button';
      shareBtn.className = 'act-btn act-share';
      shareBtn.dataset.id = post.id;
      shareBtn.textContent = 'Share';

      actionsLeft.appendChild(wahBtn);
      actionsLeft.appendChild(silenceBtn);
      actionsLeft.appendChild(copyBtn);
      actionsLeft.appendChild(shareBtn);
      actions.appendChild(actionsLeft);

      if (post.owned) {
        var actionsRight = document.createElement('div');
        actionsRight.className = 'post-actions-right';

        if (confirmingDeleteId === post.id) {
          var confirmBtn = document.createElement('button');
          confirmBtn.type = 'button';
          confirmBtn.className = 'act-btn act-delete-confirm';
          confirmBtn.dataset.id = post.id;
          confirmBtn.textContent = 'Confirm removal';

          var cancelBtn = document.createElement('button');
          cancelBtn.type = 'button';
          cancelBtn.className = 'act-btn act-delete-cancel';
          cancelBtn.textContent = 'Keep';

          actionsRight.appendChild(confirmBtn);
          actionsRight.appendChild(cancelBtn);
        } else {
          var delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'act-btn act-delete';
          delBtn.dataset.id = post.id;
          delBtn.textContent = 'Remove';
          actionsRight.appendChild(delBtn);
        }
        actions.appendChild(actionsRight);
      }

      article.appendChild(actions);
      return article;
    }

    function renderFeed() {
      updateFilterCounts();

      if (writerBarEl && writerNameEl) {
        if (activeWriter) {
          writerNameEl.textContent = activeWriter;
          writerBarEl.hidden = false;
        } else {
          writerBarEl.hidden = true;
        }
      }

      currentVisible = posts.filter(function (p) {
        if (activeFilter !== 'all' && p.form !== activeFilter) return false;
        if (activeWriter && p.author.toLowerCase() !== activeWriter.toLowerCase()) return false;
        if (searchQuery) {
          var haystack = (p.title + ' ' + p.body + ' ' + p.author + ' ' + p.form).toLowerCase();
          if (haystack.indexOf(searchQuery) === -1) return false;
        }
        return true;
      });

      feedContainer.innerHTML = '';

      if (currentVisible.length === 0) {
        var empty = document.createElement('div');
        empty.className = 'empty-state';
        var msg = document.createElement('p');
        msg.textContent = (searchQuery || activeWriter)
          ? 'No verses whisper back for that search — try another word or voice.'
          : 'These pages await their first verse. Tap the pen icon below to write.';
        empty.appendChild(msg);
        feedContainer.appendChild(empty);
        syncLoadMoreButton();
        return;
      }

      var frag = document.createDocumentFragment();
      currentVisible.forEach(function (post, idx) {
        var card = createPostCard(post, idx);
        frag.appendChild(card);
        if (cardObserver && idx >= 2) {
          cardObserver.observe(card);
        }
      });
      feedContainer.appendChild(frag);
      syncLoadMoreButton();
      updateProgress();
    }

    function syncLoadMoreButton() {
      if (!loadMoreWrapEl || !loadMoreBtnEl) return;
      var showingPoetStage = poetStageEl && !poetStageEl.hidden;
      var shouldShow = !showingPoetStage && !activeWriter && !searchQuery && feedPagination.hasMore;
      loadMoreWrapEl.hidden = !shouldShow;
      if (shouldShow) {
        var remaining = Math.max(0, feedPagination.total - remoteWorksLoaded);
        loadMoreBtnEl.disabled = isLoadingMoreWorks;
        loadMoreBtnEl.textContent = isLoadingMoreWorks
          ? 'Loading folios…'
          : (remaining > 0 ? 'Load more folios (' + remaining + ' remaining)' : 'Load more folios');
      }
    }

    function spotlightTargetPost() {
      if (!targetPostId) return;
      var targetCard = feedContainer.querySelector('[data-id="' + targetPostId.replace(/"/g, '') + '"]');
      if (targetCard) {
        targetCard.classList.add('is-visible', 'is-highlighted');
        setTimeout(function () {
          targetCard.scrollIntoView({ behavior: REDUCED_MOTION ? 'auto' : 'smooth', block: 'center' });
        }, 180);
      }
    }

    function hydrateLiveDiwanWorks() {
      if (!CAN_USE_API || !API) return;
      var ownedLocal = posts.filter(function (p) { return p && p.owned; });
      API.loadLiveWorks({
        canUseApi: CAN_USE_API,
        sort: 'most_liked',
        limit: feedPagination.limit,
        offset: 0,
        localOwnedPosts: ownedLocal,
        fallbackPosts: posts
      }).then(function (res) {
        if (!res || res.source !== 'api') return;
        posts = res.items;
        remoteWorksLoaded = typeof res.rawCount === 'number' ? res.rawCount : res.items.length;
        feedPagination = res.pagination || feedPagination;
        updateFilterCounts();
        if (!poetStageEl || poetStageEl.hidden) {
          renderFeed();
          spotlightTargetPost();
        }
      });
    }

    if (loadMoreBtnEl) {
      loadMoreBtnEl.addEventListener('click', function () {
        if (!CAN_USE_API || !API || isLoadingMoreWorks || !feedPagination.hasMore) return;
        isLoadingMoreWorks = true;
        syncLoadMoreButton();
        API.loadLiveWorks({
          canUseApi: CAN_USE_API,
          sort: 'most_liked',
          limit: feedPagination.limit,
          offset: remoteWorksLoaded,
          fallbackPosts: []
        }).then(function (res) {
          isLoadingMoreWorks = false;
          if (res && res.source === 'api' && res.items.length) {
            var seen = {};
            posts.forEach(function (p) { seen[p.id] = true; });
            res.items.forEach(function (item) {
              if (!seen[item.id]) {
                seen[item.id] = true;
                posts.push(item);
              }
            });
            remoteWorksLoaded += typeof res.rawCount === 'number' ? res.rawCount : res.items.length;
            feedPagination = res.pagination || feedPagination;
          } else {
            feedPagination.hasMore = false;
          }
          renderFeed();
        });
      });
    }

    feedContainer.addEventListener('click', function (e) {
      var writerBtn = e.target.closest('.post-author-btn');
      if (writerBtn) {
        activeWriter = writerBtn.dataset.writer;
        activatePoetSearchView({ username: activeWriter });
        return;
      }

      var btn = e.target.closest('button');
      if (!btn) return;
      var id = btn.dataset.id;

      if (btn.classList.contains('act-wah')) {
        var post = posts.find(function (p) { return p.id === id; });
        if (!post) return;
        var idx = wahIds.indexOf(id);
        if (idx === -1) {
          wahIds.push(id);
          post.wah = (post.wah || 0) + 1;
          spawnWahFloat(btn);
        } else {
          wahIds.splice(idx, 1);
          post.wah = Math.max(0, (post.wah || 0) - 1);
        }
        saveWah();
        savePosts();
        renderFeed();
        return;
      }

      if (btn.classList.contains('act-read')) {
        var idxRead = currentVisible.findIndex(function (p) { return p.id === id; });
        openMehfilWithList(currentVisible, idxRead);
        return;
      }

      if (btn.classList.contains('act-copy')) {
        var target = posts.find(function (p) { return p.id === id; });
        if (!target) return;
        var formatted = (target.title ? target.title + '\n\n' : '') +
          target.body + '\n— ' + target.author + '\n' + buildWorkShareUrl(target);
        copyText(formatted, btn);
        return;
      }

      if (btn.classList.contains('act-share')) {
        var shareTarget = posts.find(function (p) { return p.id === id; });
        if (!shareTarget) return;
        shareWorkItem(shareTarget, btn);
        return;
      }

      if (btn.classList.contains('act-delete')) {
        confirmingDeleteId = id;
        renderFeed();
        return;
      }

      if (btn.classList.contains('act-delete-cancel')) {
        confirmingDeleteId = null;
        renderFeed();
        return;
      }

      if (btn.classList.contains('act-delete-confirm')) {
        posts = posts.filter(function (p) { return p.id !== id; });
        confirmingDeleteId = null;
        savePosts();
        renderFeed();
        try {
          window.dispatchEvent(new CustomEvent('lafzon:works-changed'));
        } catch (_delEvErr) {}
        if (UUID_PATTERN.test(String(id || '')) && CAN_USE_API && AUTH && typeof AUTH.getToken === 'function' && AUTH.getToken()) {
          window.fetch('/api/profile/works?id=' + encodeURIComponent(id), {
            method: 'DELETE',
            headers: {
              Accept: 'application/json',
              Authorization: 'Bearer ' + AUTH.getToken()
            },
            credentials: 'same-origin'
          })
            .then(function () {
              try {
                window.dispatchEvent(new CustomEvent('lafzon:works-changed'));
              } catch (_delEvErr2) {}
            })
            .catch(function () {});
        }
        showToast('Verse removed from your Diwan');
      }
    });

    onPostCreatedCallback = function (newPost) {
      activeWriter = null;
      if (searchEl && searchEl.value) {
        searchEl.value = '';
        searchQuery = '';
      }
      hidePoetStage();
      if (activeFilter !== 'all' && activeFilter !== newPost.form) {
        setFilter(newPost.form);
      } else {
        updateSearchFloralMood();
        renderFeed();
      }
    };

    function openPermalinkRoute(parsedLink) {
      var mySeq = ++detailRequestSeq;
      var placeholderPoet = {
        id: parsedLink.poetSlug,
        username: parsedLink.poetSlug,
        pen_name: parsedLink.poetSlug.replace(/-/g, ' '),
        avatar_url: null,
        bio: '',
        is_verified: false,
        writings: []
      };

      selectedDetail = {
        poet: placeholderPoet,
        writingIndex: 0,
        writingMeta: { id: '', title: parsedLink.titleSlug, form_code: parsedLink.formCode, wah_count: 0 },
        workDetail: null,
        loading: true,
        error: null
      };
      renderPoetStage();

      fetchWorkByPermalink(parsedLink)
        .then(function (res) {
          if (mySeq !== detailRequestSeq) return;
          var work = res.work;
          syncWorkPageMetadata(work, false);
          if (writerBarEl && writerNameEl) {
            writerNameEl.textContent = work.author;
            writerBarEl.hidden = false;
          }

          return fetchPoetsDossiers({ username: work.authorUsername || work.author, limit: 1 })
            .then(function (poetRes) {
              if (mySeq !== detailRequestSeq) return;
              var poet = (poetRes.poets && poetRes.poets[0]) || {
                id: work.authorUsername || toPoetSlug(work.author),
                username: work.authorUsername || toPoetSlug(work.author),
                pen_name: work.author,
                avatar_url: null,
                bio: 'Independent voice on lafzon.',
                is_verified: false,
                writings: [{
                  id: work.id,
                  title: work.title,
                  form_code: work.form,
                  wah_count: work.wah
                }]
              };
              activePoetDossiers = [poet];
              activeWriter = poet.username || poet.pen_name;

              var matchedIdx = poet.writings.findIndex(function (w) { return w.id === work.id; });
              if (matchedIdx === -1) matchedIdx = 0;

              selectedDetail = {
                poet: poet,
                writingIndex: matchedIdx,
                writingMeta: poet.writings[matchedIdx] || { id: work.id, title: work.title, form_code: work.form, wah_count: work.wah },
                workDetail: work,
                loading: false,
                error: null
              };
              renderPoetStage();
            });
        })
        .catch(function () {
          if (mySeq !== detailRequestSeq) return;
          selectedDetail.loading = false;
          selectedDetail.error = 'We could not find a writing at this URL. Return to all voices to browse the Diwan.';
          renderPoetStage();
        });
    }

    updateSearchFloralMood();
    updateFilterCounts();

    var initialPermalink = parseWorkSharePath(window.location.pathname);
    if (initialPermalink) {
      openPermalinkRoute(initialPermalink);
    } else if (activeWriter) {
      activatePoetSearchView({ username: activeWriter });
    } else if (searchQuery) {
      activatePoetSearchView({ q: searchQuery });
    } else {
      hidePoetStage();
      renderFeed();
    }

    window.addEventListener('popstate', function () {
      var nextLink = parseWorkSharePath(window.location.pathname);
      if (nextLink) {
        openPermalinkRoute(nextLink);
      } else if (activePoetDossiers.length) {
        selectedDetail = null;
        renderPoetStage();
      } else {
        hidePoetStage();
        renderFeed();
      }
    });

    // If transferred from the top glassmorphic search bar to a specific creation
    spotlightTargetPost();
    hydrateLiveDiwanWorks();
  }
})(window);
