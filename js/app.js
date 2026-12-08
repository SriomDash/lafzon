/**
 * lafzon — Vintage Botanical & Editorial Collage Controller
 * Manages Velvet/Parchment atmospheres, rotating opening couplet,
 * automatic Urdu/Hindi/Roman typesetting, alternating parchment & oxblood
 * collage folios, Mehfil reading mode, and floating Wah applause.
 */
(function (global) {
  'use strict';

  var DATA = global.LAFZON_DATA;
  if (!DATA) return;

  var ALLOWED_FORMS = DATA.ALLOWED_FORMS;
  var FORM_META = DATA.FORM_META;
  var COUPLETS = DATA.OPENING_COUPLETS || [];
  var STORAGE = DATA.STORAGE_KEYS;
  var SEED_POSTS = DATA.SEED_POSTS;

  var VALID_THEMES = ['velvet', 'parchment'];
  var THEME_HEX = { velvet: '#0F0C0A', parchment: '#EAE0CC' };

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
  // 2. Rotating Opening Couplet (Sher-e-Aghaaz)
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

  // ------------------------------------------------------------------------
  // 3. Reading Progress Thread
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
  // 4. Toast & Floating Mushaira Applause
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
    }, 2400);
  }

  function spawnWahFloat(anchorEl) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!anchorEl) return;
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
  // 5. Automatic Multilingual Script Detection
  // ------------------------------------------------------------------------
  var SCRIPT_LABELS = {
    ur: 'Urdu · Nastaliq (RTL)',
    hi: 'Hindi · Devanagari',
    ro: 'Roman · Editorial Serif'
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
  // 6. Storage Helpers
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
  // 7. Utilities
  // ------------------------------------------------------------------------
  function padFolio(num) {
    return num < 10 ? 'Folio 0' + num : 'Folio ' + num;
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
  // 8. State & DOM References
  // ------------------------------------------------------------------------
  var posts = loadPosts();
  var wahIds = loadWah();
  var selectedForm = 'shayari';
  var activeFilter = 'all';
  var activeWriter = null;
  var searchQuery = '';
  var confirmingDeleteId = null;
  var currentVisible = [];
  var mehfilIndex = -1;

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

  var modalEl = document.getElementById('mehfil-modal');
  var modalCloseBtn = document.getElementById('mehfil-close');
  var modalBadgeEl = document.getElementById('mehfil-badge');
  var modalTitleEl = document.getElementById('mehfil-title');
  var modalBodyEl = document.getElementById('mehfil-body');
  var modalSigEl = document.getElementById('mehfil-signature');
  var modalPrevBtn = document.getElementById('mehfil-prev');
  var modalNextBtn = document.getElementById('mehfil-next');

  try {
    var savedAuthor = localStorage.getItem(STORAGE.author);
    if (savedAuthor && authorEl) authorEl.value = savedAuthor;
  } catch (e) {}

  // ------------------------------------------------------------------------
  // 9. Composer Controls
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
    submitBtn.textContent = 'Inscribe ' + meta.label;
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
      scriptBadgeEl.textContent = bodyEl.value.trim()
        ? SCRIPT_LABELS[sc]
        : 'Script sensed automatically · हिंदी / اردو / Roman';
    }
    bodyEl.style.height = 'auto';
    bodyEl.style.height = Math.max(144, bodyEl.scrollHeight) + 'px';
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
      errorEl.textContent = 'Please let a few lines rest on the parchment before inscribing.';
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

    showToast(FORM_META[selectedForm].label + ' inscribed into the diwan');
  });

  // ------------------------------------------------------------------------
  // 10. Filters & Search (?q= support)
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
  // 11. Silence / Mehfil Focus Reading Modal
  // ------------------------------------------------------------------------
  function renderMehfilPage(idx) {
    if (idx < 0 || idx >= currentVisible.length) return;
    mehfilIndex = idx;
    var post = currentVisible[idx];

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
    modalNextBtn.disabled = idx >= currentVisible.length - 1;
    modalPrevBtn.style.opacity = modalPrevBtn.disabled ? '0.35' : '1';
    modalNextBtn.style.opacity = modalNextBtn.disabled ? '0.35' : '1';
  }

  function openMehfil(postId) {
    var idx = currentVisible.findIndex(function (p) { return p.id === postId; });
    if (idx === -1 || !modalEl) return;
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
      if (mehfilIndex < currentVisible.length - 1) renderMehfilPage(mehfilIndex + 1);
    });
  }
  if (modalEl) {
    modalEl.addEventListener('click', function (e) {
      if (e.target === modalEl) closeMehfil();
    });
  }
  document.addEventListener('keydown', function (e) {
    if (!modalEl || !modalEl.classList.contains('is-open')) return;
    if (e.key === 'Escape') closeMehfil();
    if (e.key === 'ArrowLeft' && mehfilIndex > 0) renderMehfilPage(mehfilIndex - 1);
    if (e.key === 'ArrowRight' && mehfilIndex < currentVisible.length - 1) renderMehfilPage(mehfilIndex + 1);
  });

  // ------------------------------------------------------------------------
  // 12. Scroll Reveal Observer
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
  // 13. Safe DOM Rendering of Alternating Collage Folios
  // ------------------------------------------------------------------------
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

    // Meta row
    var meta = document.createElement('div');
    meta.className = 'post-meta';

    var metaLeft = document.createElement('div');
    metaLeft.className = 'post-meta-left';

    var folioNum = document.createElement('span');
    folioNum.className = 'folio-num';
    folioNum.textContent = padFolio(index + 1);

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

    // Printed-book Signature Row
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

    // Actions Row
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

    var spark = document.createElement('span');
    spark.className = 'wah-spark';
    spark.setAttribute('aria-hidden', 'true');
    spark.textContent = liked ? '✦' : '✧';

    var wahLabel = document.createElement('span');
    wahLabel.textContent = 'Wah · ' + (post.wah || 0);

    wahBtn.appendChild(spark);
    wahBtn.appendChild(wahLabel);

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

  function render() {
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

    feedEl.innerHTML = '';

    if (currentVisible.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'empty-state';
      var msg = document.createElement('p');
      if (searchQuery || activeWriter) {
        msg.textContent = 'No verses whisper back for that search — try another word or voice.';
      } else {
        var label = activeFilter === 'all' ? 'verse' : FORM_META[activeFilter].label.toLowerCase();
        msg.textContent = 'These pages await their first ' + label + '. Take the pen above.';
      }
      empty.appendChild(msg);
      feedEl.appendChild(empty);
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
    feedEl.appendChild(frag);
    updateProgress();
  }

  // ------------------------------------------------------------------------
  // 14. Delegated Feed Interactions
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
        spawnWahFloat(btn);
      } else {
        wahIds.splice(idx, 1);
        post.wah = Math.max(0, (post.wah || 0) - 1);
      }
      saveWah();
      savePosts();
      render();
      return;
    }

    if (btn.classList.contains('act-read')) {
      openMehfil(id);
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
      showToast('Verse removed from your diwan');
    }
  });

  // Initialize
  setComposerForm('shayari');
  syncInputScripts();
  render();
})(window);
