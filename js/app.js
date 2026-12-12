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

  var ALLOWED_FORMS = DATA.ALLOWED_FORMS;
  var FORM_META = DATA.FORM_META;
  var COUPLETS = DATA.OPENING_COUPLETS || [];
  var SHOWCASES = DATA.SHOWCASES || [];
  var STORAGE = DATA.STORAGE_KEYS;
  var SEED_POSTS = DATA.SEED_POSTS;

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
  // 5b. Hidden Top-Left Personal Profile Drawer
  // ------------------------------------------------------------------------
  var profileOpenBtn = document.getElementById('open-profile-drawer');
  var profileCloseBtn = document.getElementById('close-profile-drawer');
  var profileDrawer = document.getElementById('profile-drawer');
  var profileBackdrop = document.getElementById('profile-drawer-backdrop');
  var profileAvatarEl = document.getElementById('profile-avatar');
  var profileNameEl = document.getElementById('profile-name');
  var profilePostsCountEl = document.getElementById('profile-posts-count');
  var profileWahCountEl = document.getElementById('profile-wah-count');
  var profileWorksLink = document.getElementById('profile-works-link');
  var profileWriteBtn = document.getElementById('profile-write-btn');

  function syncProfileDrawer() {
    var savedPen = '';
    try { savedPen = (localStorage.getItem(STORAGE.author) || '').trim(); } catch (e) {}
    var displayName = savedPen || 'Guest Writer';
    if (profileNameEl) profileNameEl.textContent = displayName;
    if (profileAvatarEl) profileAvatarEl.textContent = displayName.charAt(0).toUpperCase();
    var ownCount = posts.filter(function (p) { return p.owned; }).length;
    if (profilePostsCountEl) profilePostsCountEl.textContent = String(ownCount);
    if (profileWahCountEl) profileWahCountEl.textContent = String(wahIds.length);
    if (profileWorksLink) {
      profileWorksLink.href = savedPen
        ? 'diwan.html?writer=' + encodeURIComponent(savedPen)
        : 'diwan.html';
    }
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

    function closeDropdown() {
      globalSearchDropdown.classList.remove('is-open');
      globalSearchInput.setAttribute('aria-expanded', 'false');
      activeIdx = -1;
    }

    function openDropdown() {
      globalSearchDropdown.classList.add('is-open');
      globalSearchInput.setAttribute('aria-expanded', 'true');
    }

    function getUniqueWriters() {
      var map = {};
      var list = [];
      posts.forEach(function (p) {
        var name = (p.author || 'Anonymous').trim();
        var key = name.toLowerCase();
        if (!map[key]) {
          map[key] = { name: name, count: 0 };
          list.push(map[key]);
        }
        map[key].count++;
      });
      return list;
    }

    function renderDropdown(rawTerm) {
      var term = (rawTerm || '').trim().toLowerCase();
      globalSearchDropdown.innerHTML = '';
      activeIdx = -1;

      var writers = getUniqueWriters();
      var matchedWriters = term
        ? writers.filter(function (w) { return w.name.toLowerCase().indexOf(term) !== -1; }).slice(0, 4)
        : writers.slice(0, 3);

      var matchedWorks = term
        ? posts.filter(function (p) {
            var hay = ((p.title || '') + ' ' + p.body + ' ' + p.author + ' ' + p.form).toLowerCase();
            return hay.indexOf(term) !== -1;
          }).slice(0, 6)
        : posts.slice(0, 4);

      if (!matchedWriters.length && !matchedWorks.length) {
        var empty = document.createElement('div');
        empty.className = 'search-empty-msg';
        empty.textContent = 'No writers or verses found for “' + rawTerm.trim() + '”.';
        globalSearchDropdown.appendChild(empty);
        openDropdown();
        return;
      }

      if (matchedWriters.length) {
        var wLabel = document.createElement('div');
        wLabel.className = 'search-group-label';
        wLabel.textContent = term ? 'Independent Writers' : 'Featured Writers';
        globalSearchDropdown.appendChild(wLabel);

        matchedWriters.forEach(function (w) {
          var a = document.createElement('a');
          a.className = 'search-result-item';
          a.setAttribute('role', 'option');
          a.href = 'diwan.html?writer=' + encodeURIComponent(w.name);

          var main = document.createElement('span');
          main.className = 'search-result-main';

          var title = document.createElement('span');
          title.className = 'search-result-title';
          title.textContent = w.name;

          var sub = document.createElement('span');
          sub.className = 'search-result-sub';
          sub.textContent = w.count + (w.count === 1 ? ' inscribed work' : ' inscribed works');

          main.appendChild(title);
          main.appendChild(sub);

          var pill = document.createElement('span');
          pill.className = 'search-result-pill pill-writer';
          pill.textContent = 'Writer';

          a.appendChild(main);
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
          a.href = 'diwan.html?post=' + encodeURIComponent(p.id);

          var firstLine = (p.body || '').split('\n')[0];
          var main = document.createElement('span');
          main.className = 'search-result-main';

          var title = document.createElement('span');
          title.className = 'search-result-title';
          title.textContent = p.title || firstLine;

          var sub = document.createElement('span');
          sub.className = 'search-result-sub';
          sub.textContent = 'by ' + p.author + (p.title ? ' · ' + firstLine : '');

          main.appendChild(title);
          main.appendChild(sub);

          var pill = document.createElement('span');
          pill.className = 'search-result-pill';
          pill.textContent = FORM_META[p.form].label;

          a.appendChild(main);
          a.appendChild(pill);
          globalSearchDropdown.appendChild(a);
        });
      }

      openDropdown();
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
  var bodyEl = document.getElementById('poem-body');
  var authorEl = document.getElementById('poem-author');
  var submitBtn = document.getElementById('submit-post');
  var errorEl = document.getElementById('composer-error');
  var selectedForm = 'shayari';
  var onPostCreatedCallback = null;

  try {
    var savedAuthor = localStorage.getItem(STORAGE.author);
    if (savedAuthor && authorEl) authorEl.value = savedAuthor;
  } catch (e) {}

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
    if (titleEl) titleEl.placeholder = meta.titlePlaceholder;
    if (bodyEl) bodyEl.placeholder = meta.placeholder;
    if (submitBtn) submitBtn.textContent = 'Post ' + meta.label;
    if (errorEl) errorEl.textContent = '';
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
      applyScriptClass(titleEl, titleEl.value);
    });
  }

  if (formEl) {
    formEl.addEventListener('submit', function (e) {
      e.preventDefault();
      if (ALLOWED_FORMS.indexOf(selectedForm) === -1) return;

      var rawBody = bodyEl.value.replace(/\r\n/g, '\n').trim();
      if (!rawBody) {
        errorEl.textContent = 'Please let a few lines rest on the page before posting.';
        bodyEl.focus();
        return;
      }

      var rawTitle = titleEl.value.trim();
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

      titleEl.value = '';
      bodyEl.value = '';
      errorEl.textContent = '';
      applyScriptClass(titleEl, '');
      syncComposerScripts();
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
  if (showcasesRoot && SHOWCASES.length) {
    initHomeShowcases(showcasesRoot, SHOWCASES);
  }

  function initHomeShowcases(container, shelves) {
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
            slide.body + '\n— ' + slide.author + ' (lafzon.in)';
          copyText(formatted, copyBtn);
        });

        actions.appendChild(wahBtn);
        actions.appendChild(readBtn);
        actions.appendChild(copyBtn);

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

    var feedHeaderEl = document.getElementById('feed-header');
    var floralBadgeEl = document.getElementById('search-floral-badge');
    var searchEl = document.getElementById('feed-search');
    var writerBarEl = document.getElementById('active-writer-bar');
    var writerNameEl = document.getElementById('active-writer-name');
    var clearWriterBtn = document.getElementById('clear-writer-filter');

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

    function setFilter(next) {
      activeFilter = next;
      confirmingDeleteId = null;
      document.querySelectorAll('.filter-btn').forEach(function (btn) {
        btn.setAttribute('aria-pressed', btn.dataset.filter === next ? 'true' : 'false');
      });
      updateSearchFloralMood();
      renderFeed();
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
        updateSearchFloralMood();
        renderFeed();
      });
    }

    if (clearWriterBtn) {
      clearWriterBtn.addEventListener('click', function () {
        activeWriter = null;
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
      authorBtn.title = 'Read all works by ' + post.author;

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

      actionsLeft.appendChild(wahBtn);
      actionsLeft.appendChild(silenceBtn);
      actionsLeft.appendChild(copyBtn);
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
      var counts = { all: posts.length, ghazal: 0, shayari: 0, nazm: 0 };
      posts.forEach(function (p) {
        if (counts[p.form] !== undefined) counts[p.form]++;
      });

      document.getElementById('count-all').textContent = counts.all;
      document.getElementById('count-ghazal').textContent = counts.ghazal;
      document.getElementById('count-shayari').textContent = counts.shayari;
      document.getElementById('count-nazm').textContent = counts.nazm;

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
      updateProgress();
    }

    feedContainer.addEventListener('click', function (e) {
      var writerBtn = e.target.closest('.post-author-btn');
      if (writerBtn) {
        activeWriter = writerBtn.dataset.writer;
        renderFeed();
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
          target.body + '\n— ' + target.author + ' (lafzon.in)';
        copyText(formatted, btn);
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
        showToast('Verse removed from your Diwan');
      }
    });

    onPostCreatedCallback = function (newPost) {
      activeWriter = null;
      if (searchEl && searchEl.value) {
        searchEl.value = '';
        searchQuery = '';
      }
      if (activeFilter !== 'all' && activeFilter !== newPost.form) {
        setFilter(newPost.form);
      } else {
        updateSearchFloralMood();
        renderFeed();
      }
    };

    updateSearchFloralMood();
    renderFeed();

    // If transferred from the top glassmorphic search bar to a specific creation
    if (targetPostId) {
      var targetCard = feedContainer.querySelector('[data-id="' + targetPostId.replace(/"/g, '') + '"]');
      if (targetCard) {
        targetCard.classList.add('is-visible', 'is-highlighted');
        setTimeout(function () {
          targetCard.scrollIntoView({ behavior: REDUCED_MOTION ? 'auto' : 'smooth', block: 'center' });
        }, 180);
      }
    }
  }
})(window);
