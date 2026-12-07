/**
 * lafzon — Application Controller
 * Handles 3-theme switching, automatic Urdu/Hindi/Roman typography,
 * verse publishing, search & independent writer filtering, scroll reveals,
 * and accessible toast feedback.
 */
(function (global) {
  'use strict';

  var DATA = global.LAFZON_DATA;
  if (!DATA) return;

  var ALLOWED_FORMS = DATA.ALLOWED_FORMS;
  var FORM_META = DATA.FORM_META;
  var STORAGE = DATA.STORAGE_KEYS;
  var SEED_POSTS = DATA.SEED_POSTS;

  var VALID_THEMES = ['paper', 'sepia', 'night'];

  // ------------------------------------------------------------------------
  // 1. Theme Manager (Paper / Sepia / Night)
  // ------------------------------------------------------------------------
  var root = document.documentElement;
  var themeButtons = Array.prototype.slice.call(document.querySelectorAll('.theme-opt'));
  var metaThemeColor = document.querySelector('meta[name="theme-color"]');
  var THEME_HEX = { paper: '#FAF5EC', sepia: '#F2E7D3', night: '#090E1C' };

  function resolveInitialTheme() {
    try {
      var saved = localStorage.getItem(STORAGE.theme);
      // Migrate legacy v1 light/dark values gracefully
      if (saved === 'light') return 'paper';
      if (saved === 'dark') return 'night';
      if (VALID_THEMES.indexOf(saved) !== -1) return saved;
    } catch (e) {}
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'paper';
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
  // 2. Reading Progress Bar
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
  // 3. Toast Feedback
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
    }, 2200);
  }

  // ------------------------------------------------------------------------
  // 4. Script Detection (Urdu / Devanagari / Roman)
  // ------------------------------------------------------------------------
  var SCRIPT_LABELS = {
    ur: 'Urdu · Nastaliq',
    hi: 'Hindi · Devanagari',
    ro: 'Roman · Latin'
  };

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

  // ------------------------------------------------------------------------
  // 5. Storage Helpers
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

  // ------------------------------------------------------------------------
  // 6. Utilities
  // ------------------------------------------------------------------------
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
  // 7. State & DOM References
  // ------------------------------------------------------------------------
  var posts = loadPosts();
  var wahIds = loadWah();
  var selectedForm = 'shayari';
  var activeFilter = 'all';
  var activeWriter = null;
  var searchQuery = '';
  var confirmingDeleteId = null;
  var justLikedId = null;

  var formEl = document.getElementById('post-form');
  var titleEl = document.getElementById('poem-title');
  var bodyEl = document.getElementById('poem-body');
  var authorEl = document.getElementById('poem-author');
  var submitBtn = document.getElementById('submit-post');
  var errorEl = document.getElementById('composer-error');
  var scriptBadgeEl = document.getElementById('script-indicator');
  var feedEl = document.getElementById('posts-feed');
  var searchEl = document.getElementById('feed-search');
  var writerBarEl = document.getElementById('active-writer-bar');
  var writerNameEl = document.getElementById('active-writer-name');
  var clearWriterBtn = document.getElementById('clear-writer-filter');
  var statWorksEl = document.getElementById('stat-works');
  var statWritersEl = document.getElementById('stat-writers');

  // Restore last used pen name
  try {
    var savedAuthor = localStorage.getItem(STORAGE.author);
    if (savedAuthor && authorEl) authorEl.value = savedAuthor;
  } catch (e) {}

  // ------------------------------------------------------------------------
  // 8. Composer Controls
  // ------------------------------------------------------------------------
  function setComposerForm(form) {
    if (ALLOWED_FORMS.indexOf(form) === -1) return;
    selectedForm = form;
    var meta = FORM_META[form];
    document.querySelectorAll('.form-tab').forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.dataset.form === form ? 'true' : 'false');
    });
    titleEl.placeholder = meta.titlePlaceholder;
    bodyEl.placeholder = meta.placeholder;
    submitBtn.textContent = 'Publish ' + meta.label;
    errorEl.textContent = '';
  }

  document.querySelectorAll('.form-tab').forEach(function (btn) {
    btn.addEventListener('click', function () {
      setComposerForm(btn.dataset.form);
      bodyEl.focus();
    });
  });

  function syncInputScripts() {
    var sc = applyScriptClass(bodyEl, bodyEl.value);
    if (scriptBadgeEl) {
      scriptBadgeEl.textContent = bodyEl.value.trim() ? SCRIPT_LABELS[sc] : 'Auto script · हिंदी / اردو / Roman';
    }
    bodyEl.style.height = 'auto';
    bodyEl.style.height = Math.max(124, bodyEl.scrollHeight) + 'px';
  }

  bodyEl.addEventListener('input', function () {
    errorEl.textContent = '';
    syncInputScripts();
  });

  titleEl.addEventListener('input', function () {
    applyScriptClass(titleEl, titleEl.value);
  });

  bodyEl.addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      formEl.requestSubmit();
    }
  });

  formEl.addEventListener('submit', function (e) {
    e.preventDefault();
    if (ALLOWED_FORMS.indexOf(selectedForm) === -1) return;

    var rawBody = bodyEl.value.replace(/\r\n/g, '\n').trim();
    if (!rawBody) {
      errorEl.textContent = 'Please write your ' + FORM_META[selectedForm].label.toLowerCase() + ' before publishing.';
      bodyEl.focus();
      return;
    }

    var rawTitle = titleEl.value.trim();
    var rawAuthor = authorEl.value.trim();

    if (rawAuthor) {
      try { localStorage.setItem(STORAGE.author, rawAuthor); } catch (err) {}
    }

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
    syncInputScripts();

    activeWriter = null;
    if (searchEl && searchEl.value) {
      searchEl.value = '';
      searchQuery = '';
    }

    if (activeFilter !== 'all' && activeFilter !== selectedForm) {
      setFilter(selectedForm);
    } else {
      render();
    }

    showToast(FORM_META[selectedForm].label + ' published to lafzon');
  });

  // ------------------------------------------------------------------------
  // 9. Filters & Search
  // ------------------------------------------------------------------------
  function setFilter(next) {
    activeFilter = next;
    confirmingDeleteId = null;
    document.querySelectorAll('.filter-btn').forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.dataset.filter === next ? 'true' : 'false');
    });
    render();
  }

  document.querySelectorAll('.filter-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      setFilter(btn.dataset.filter);
    });
  });

  if (searchEl) {
    // Support ?q= query parameter (aligns with Schema.org SearchAction)
    try {
      var urlQuery = new URLSearchParams(window.location.search).get('q');
      if (urlQuery) {
        searchEl.value = urlQuery;
        searchQuery = urlQuery.trim().toLowerCase();
      }
    } catch (e) {}

    searchEl.addEventListener('input', function () {
      searchQuery = searchEl.value.trim().toLowerCase();
      render();
    });
  }

  if (clearWriterBtn) {
    clearWriterBtn.addEventListener('click', function () {
      activeWriter = null;
      render();
    });
  }

  // ------------------------------------------------------------------------
  // 10. Scroll Reveal Observer
  // ------------------------------------------------------------------------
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

  // ------------------------------------------------------------------------
  // 11. Safe DOM Rendering
  // ------------------------------------------------------------------------
  function updateHeroStats() {
    if (statWorksEl) statWorksEl.textContent = String(posts.length);
    if (statWritersEl) {
      var writerMap = {};
      posts.forEach(function (p) {
        var key = (p.author || 'Anonymous').toLowerCase();
        writerMap[key] = true;
      });
      statWritersEl.textContent = String(Object.keys(writerMap).length);
    }
  }

  function createPostCard(post, index) {
    var article = document.createElement('article');
    article.className = 'post';
    article.dataset.id = post.id;
    article.setAttribute('itemscope', '');
    article.setAttribute('itemtype', 'https://schema.org/CreativeWork');

    if (!cardObserver || index < 3) {
      article.classList.add('is-visible');
    }

    // Meta row
    var meta = document.createElement('div');
    meta.className = 'post-meta';

    var metaLeft = document.createElement('div');
    metaLeft.className = 'post-meta-left';

    var badge = document.createElement('span');
    badge.className = 'badge badge-' + post.form;
    badge.setAttribute('itemprop', 'genre');
    badge.textContent = FORM_META[post.form].label;

    var authorBtn = document.createElement('button');
    authorBtn.type = 'button';
    authorBtn.className = 'post-author-btn';
    authorBtn.dataset.writer = post.author;
    authorBtn.title = 'View all works by ' + post.author;

    var authorSpan = document.createElement('span');
    authorSpan.setAttribute('itemprop', 'author');
    authorSpan.textContent = post.author;
    authorBtn.appendChild(authorSpan);

    if (post.owned) {
      var tag = document.createElement('span');
      tag.className = 'writer-tag';
      tag.textContent = 'You';
      authorBtn.appendChild(tag);
    }

    metaLeft.appendChild(badge);
    metaLeft.appendChild(authorBtn);

    var time = document.createElement('time');
    time.className = 'post-time';
    time.dateTime = new Date(post.createdAt).toISOString();
    time.setAttribute('itemprop', 'datePublished');
    time.textContent = timeAgo(post.createdAt);

    meta.appendChild(metaLeft);
    meta.appendChild(time);
    article.appendChild(meta);

    // Optional Title
    if (post.title) {
      var h3 = document.createElement('h3');
      h3.className = 'post-title';
      h3.setAttribute('itemprop', 'headline');
      applyScriptClass(h3, post.title);
      h3.textContent = post.title;
      article.appendChild(h3);
    }

    // Verse Body
    var body = document.createElement('p');
    body.className = 'post-body';
    body.setAttribute('itemprop', 'text');
    applyScriptClass(body, post.body);
    body.textContent = post.body;
    article.appendChild(body);

    // Actions Row
    var actions = document.createElement('div');
    actions.className = 'post-actions';

    var actionsLeft = document.createElement('div');
    actionsLeft.className = 'post-actions-left';

    var liked = wahIds.indexOf(post.id) !== -1;
    var wahBtn = document.createElement('button');
    wahBtn.type = 'button';
    wahBtn.className = 'act-btn act-wah' + (justLikedId === post.id ? ' just-liked' : '');
    wahBtn.dataset.id = post.id;
    wahBtn.setAttribute('aria-pressed', liked ? 'true' : 'false');

    var spark = document.createElement('span');
    spark.className = 'wah-spark';
    spark.setAttribute('aria-hidden', 'true');
    spark.textContent = liked ? '✦' : '✧';

    var wahLabel = document.createElement('span');
    wahLabel.textContent = 'Wah · ' + (post.wah || 0);

    wahBtn.appendChild(spark);
    wahBtn.appendChild(wahLabel);

    var copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'act-btn act-copy';
    copyBtn.dataset.id = post.id;
    copyBtn.textContent = 'Copy';

    actionsLeft.appendChild(wahBtn);
    actionsLeft.appendChild(copyBtn);
    actions.appendChild(actionsLeft);

    if (post.owned) {
      var actionsRight = document.createElement('div');
      actionsRight.className = 'post-actions-right';

      if (confirmingDeleteId === post.id) {
        var confirmBtn = document.createElement('button');
        confirmBtn.type = 'button';
        confirmBtn.className = 'act-btn act-btn-danger act-delete-confirm';
        confirmBtn.dataset.id = post.id;
        confirmBtn.textContent = 'Confirm delete';

        var cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'act-btn act-delete-cancel';
        cancelBtn.textContent = 'Cancel';

        actionsRight.appendChild(confirmBtn);
        actionsRight.appendChild(cancelBtn);
      } else {
        var delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'act-btn act-btn-danger act-delete';
        delBtn.dataset.id = post.id;
        delBtn.textContent = 'Delete';
        actionsRight.appendChild(delBtn);
      }
      actions.appendChild(actionsRight);
    }

    article.appendChild(actions);
    return article;
  }

  function render() {
    var counts = { all: posts.length, ghazal: 0, shayari: 0, nazm: 0 };
    posts.forEach(function (p) {
      if (counts[p.form] !== undefined) counts[p.form]++;
    });

    document.getElementById('count-all').textContent = counts.all;
    document.getElementById('count-ghazal').textContent = counts.ghazal;
    document.getElementById('count-shayari').textContent = counts.shayari;
    document.getElementById('count-nazm').textContent = counts.nazm;
    updateHeroStats();

    if (writerBarEl && writerNameEl) {
      if (activeWriter) {
        writerNameEl.textContent = activeWriter;
        writerBarEl.hidden = false;
      } else {
        writerBarEl.hidden = true;
      }
    }

    var visible = posts.filter(function (p) {
      if (activeFilter !== 'all' && p.form !== activeFilter) return false;
      if (activeWriter && p.author.toLowerCase() !== activeWriter.toLowerCase()) return false;
      if (searchQuery) {
        var haystack = (p.title + ' ' + p.body + ' ' + p.author + ' ' + p.form).toLowerCase();
        if (haystack.indexOf(searchQuery) === -1) return false;
      }
      return true;
    });

    feedEl.innerHTML = '';

    if (visible.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'empty-state';
      var msg = document.createElement('p');
      if (searchQuery || activeWriter) {
        msg.textContent = 'No verses match your current search or writer filter.';
      } else {
        var label = activeFilter === 'all' ? 'verse' : FORM_META[activeFilter].label.toLowerCase();
        msg.textContent = 'No ' + label + ' published yet. Write the first one above.';
      }
      empty.appendChild(msg);
      feedEl.appendChild(empty);
      return;
    }

    var frag = document.createDocumentFragment();
    visible.forEach(function (post, idx) {
      var card = createPostCard(post, idx);
      frag.appendChild(card);
      if (cardObserver && idx >= 3) {
        cardObserver.observe(card);
      }
    });
    feedEl.appendChild(frag);
    justLikedId = null;
    updateProgress();
  }

  // ------------------------------------------------------------------------
  // 12. Delegated Feed Interactions
  // ------------------------------------------------------------------------
  feedEl.addEventListener('click', function (e) {
    var writerBtn = e.target.closest('.post-author-btn');
    if (writerBtn) {
      activeWriter = writerBtn.dataset.writer;
      render();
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
        justLikedId = id;
      } else {
        wahIds.splice(idx, 1);
        post.wah = Math.max(0, (post.wah || 0) - 1);
      }
      saveWah();
      savePosts();
      render();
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
      render();
      return;
    }

    if (btn.classList.contains('act-delete-cancel')) {
      confirmingDeleteId = null;
      render();
      return;
    }

    if (btn.classList.contains('act-delete-confirm')) {
      posts = posts.filter(function (p) { return p.id !== id; });
      confirmingDeleteId = null;
      savePosts();
      render();
      showToast('Verse removed');
    }
  });

  // Initialize
  setComposerForm('shayari');
  syncInputScripts();
  render();
})(window);
