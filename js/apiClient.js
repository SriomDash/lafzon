/**
 * lafzon — Modular Live GET API Hydration Client (Browser + Node CommonJS)
 * Connects Home showcases, Diwan anthology stream, and global search to live
 * GET endpoints (/api/showcases, /api/works, /api/search) with graceful local
 * fallback when running offline, via file://, or if the API is temporarily down.
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LAFZON_API = factory();
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var ALLOWED_FORMS = ['ghazal', 'nazm', 'shayari'];

  function detectScriptBasic(text) {
    if (!text) return 'ro';
    var ur = (text.match(/[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length;
    var hi = (text.match(/[\u0900-\u097F]/g) || []).length;
    if (ur > 0 && ur >= hi) return 'ur';
    if (hi > 0) return 'hi';
    return 'ro';
  }

  /**
   * Normalizes a v_works_feed API record into the frontend post/slide structure.
   */
  function mapApiWorkToFrontend(row) {
    if (!row || typeof row !== 'object') return null;
    var rawForm = String(row.form_code || row.form || 'shayari').trim().toLowerCase();
    var form = ALLOWED_FORMS.indexOf(rawForm) !== -1 ? rawForm : 'shayari';
    var body = typeof row.body === 'string' ? row.body : '';
    var createdMs = row.created_at
      ? new Date(row.created_at).getTime()
      : (typeof row.createdAt === 'number' ? row.createdAt : Date.now());
    if (!Number.isFinite(createdMs)) createdMs = Date.now();

    return {
      id: String(row.id || ''),
      form: form,
      title: typeof row.title === 'string' ? row.title : '',
      body: body,
      author: row.author_name || row.author || 'Anonymous',
      authorUsername: row.author_username || row.authorUsername || '',
      scriptCode: row.script_code || row.scriptCode || detectScriptBasic(body),
      wah: typeof row.wah_count === 'number' ? row.wah_count : (typeof row.wah === 'number' ? row.wah : 0),
      views: typeof row.views_count === 'number' ? row.views_count : (typeof row.views === 'number' ? row.views : 0),
      createdAt: createdMs,
      share_path: row.share_path || '',
      share_url: row.share_url || '',
      owned: Boolean(row.owned)
    };
  }

  /**
   * Hydrates the 3 Home showcases from GET /api/showcases while preserving
   * editorial kickers and subtitles from fallback metadata.
   */
  function mapApiShowcasesToFrontend(apiShowcases, fallbackShowcases) {
    var fallbacks = Array.isArray(fallbackShowcases) ? fallbackShowcases : [];
    if (!Array.isArray(apiShowcases) || apiShowcases.length === 0) {
      return fallbacks;
    }

    var fallbackById = {};
    fallbacks.forEach(function (shelf) {
      if (shelf && shelf.id) fallbackById[shelf.id] = shelf;
    });

    var mapped = apiShowcases.map(function (shelf) {
      var fb = fallbackById[shelf.id] || {};
      var slides = Array.isArray(shelf.slides)
        ? shelf.slides.map(mapApiWorkToFrontend).filter(function (s) { return s && s.body; })
        : [];
      return {
        id: shelf.id || fb.id || 'showcase',
        kicker: shelf.kicker || fb.kicker || 'Curated Selection',
        title: shelf.title || fb.title || 'Featured Anthology',
        subtitle: shelf.subtitle || fb.subtitle || '',
        formFilter: shelf.formFilter || fb.formFilter || 'all',
        slides: slides.length > 0 ? slides : (Array.isArray(fb.slides) ? fb.slides : [])
      };
    }).filter(function (s) { return s.slides && s.slides.length > 0; });

    return mapped.length > 0 ? mapped : fallbacks;
  }

  /**
   * Merges locally authored (owned: true) posts ahead of remote API works without duplicates.
   */
  function mergeOwnedPostsWithRemote(remoteItems, localOwnedPosts, formFilter) {
    var owned = Array.isArray(localOwnedPosts)
      ? localOwnedPosts.filter(function (p) {
          if (!p || !p.owned) return false;
          if (formFilter && formFilter !== 'all' && p.form !== formFilter) return false;
          return true;
        })
      : [];

    var seenIds = {};
    var merged = [];
    owned.forEach(function (p) {
      if (p.id && !seenIds[p.id]) {
        seenIds[p.id] = true;
        merged.push(p);
      }
    });
    (remoteItems || []).forEach(function (item) {
      if (item && item.id && !seenIds[item.id]) {
        seenIds[item.id] = true;
        merged.push(item);
      }
    });
    return merged;
  }

  function safeJsonFetch(fetchFn, url) {
    return fetchFn(url, { headers: { Accept: 'application/json' } })
      .then(function (resp) {
        if (!resp || !resp.ok) {
          throw new Error('HTTP ' + (resp ? resp.status : 'ERROR'));
        }
        return resp.json();
      })
      .then(function (payload) {
        if (!payload || payload.ok !== true || !payload.data) {
          throw new Error('Malformed API payload');
        }
        return payload.data;
      });
  }

  /**
   * Fetches Home's 3 curated showcases (5 slides each) from GET /api/showcases
   * with automatic graceful fallback to static showcase data.
   */
  function loadLiveShowcases(options) {
    var opts = options || {};
    var fallback = Array.isArray(opts.fallbackShowcases) ? opts.fallbackShowcases : [];
    var canUseApi = Boolean(opts.canUseApi);
    var fetchFn = opts.fetchFn || (typeof fetch === 'function' ? fetch : null);
    var limit = typeof opts.limit === 'number' ? opts.limit : 5;

    if (!canUseApi || !fetchFn) {
      return Promise.resolve({ showcases: fallback, source: 'local' });
    }

    var url = '/api/showcases?limit=' + encodeURIComponent(String(limit));
    return safeJsonFetch(fetchFn, url)
      .then(function (data) {
        var hydrated = mapApiShowcasesToFrontend(data.showcases, fallback);
        var hasLiveSlides = Array.isArray(data.showcases) &&
          data.showcases.some(function (s) { return Array.isArray(s.slides) && s.slides.length > 0; });
        return {
          showcases: hydrated,
          source: hasLiveSlides ? 'api' : 'local'
        };
      })
      .catch(function () {
        return { showcases: fallback, source: 'local' };
      });
  }

  /**
   * Fetches paginated Diwan anthology works from GET /api/works with optional
   * form/search/writer/sort filters and graceful local fallback.
   */
  function loadLiveWorks(options) {
    var opts = options || {};
    var fallbackPosts = Array.isArray(opts.fallbackPosts) ? opts.fallbackPosts : [];
    var localOwnedPosts = Array.isArray(opts.localOwnedPosts) ? opts.localOwnedPosts : [];
    var canUseApi = Boolean(opts.canUseApi);
    var fetchFn = opts.fetchFn || (typeof fetch === 'function' ? fetch : null);
    var form = opts.form && opts.form !== 'all' ? opts.form : '';
    var q = typeof opts.q === 'string' ? opts.q.trim() : '';
    var writer = typeof opts.writer === 'string' ? opts.writer.trim() : '';
    var sort = opts.sort || 'most_liked';
    var limit = typeof opts.limit === 'number' ? opts.limit : 20;
    var offset = typeof opts.offset === 'number' ? opts.offset : 0;

    function buildFallbackResult() {
      var qLower = q.toLowerCase();
      var writerLower = writer.toLowerCase();
      var filtered = fallbackPosts.filter(function (p) {
        if (!p) return false;
        if (form && p.form !== form) return false;
        if (writerLower && String(p.author || '').toLowerCase() !== writerLower) return false;
        if (qLower) {
          var hay = ((p.title || '') + ' ' + (p.body || '') + ' ' + (p.author || '') + ' ' + (p.form || '')).toLowerCase();
          if (hay.indexOf(qLower) === -1) return false;
        }
        return true;
      });
      var slice = filtered.slice(offset, offset + limit);
      return {
        items: slice,
        pagination: {
          total: filtered.length,
          limit: limit,
          offset: offset,
          hasMore: offset + slice.length < filtered.length
        },
        source: 'local'
      };
    }

    if (!canUseApi || !fetchFn) {
      return Promise.resolve(buildFallbackResult());
    }

    var params = new URLSearchParams();
    if (form) params.set('form', form);
    if (q) params.set('q', q);
    if (writer) params.set('writer', writer);
    if (sort) params.set('sort', sort);
    params.set('limit', String(limit));
    params.set('offset', String(offset));

    return safeJsonFetch(fetchFn, '/api/works?' + params.toString())
      .then(function (data) {
        var mapped = Array.isArray(data.items)
          ? data.items.map(mapApiWorkToFrontend).filter(Boolean)
          : [];
        var merged = offset === 0 && !q && !writer
          ? mergeOwnedPostsWithRemote(mapped, localOwnedPosts, form || 'all')
          : mapped;
        var total = data.pagination && typeof data.pagination.total === 'number'
          ? data.pagination.total
          : mapped.length;
        return {
          items: merged,
          rawCount: mapped.length,
          pagination: {
            total: total,
            limit: limit,
            offset: offset,
            hasMore: offset + mapped.length < total
          },
          source: 'api'
        };
      })
      .catch(function () {
        return buildFallbackResult();
      });
  }

  /**
   * Fetches live global search creations and writers from GET /api/search
   * with seamless local fallback.
   */
  function loadLiveSearch(options) {
    var opts = options || {};
    var q = typeof opts.q === 'string' ? opts.q.trim() : '';
    var writerLimit = typeof opts.writerLimit === 'number' ? opts.writerLimit : 5;
    var workLimit = typeof opts.workLimit === 'number' ? opts.workLimit : 6;
    var canUseApi = Boolean(opts.canUseApi);
    var fetchFn = opts.fetchFn || (typeof fetch === 'function' ? fetch : null);
    var fallbackWorks = Array.isArray(opts.fallbackWorks) ? opts.fallbackWorks : [];
    var fallbackWriters = Array.isArray(opts.fallbackWriters) ? opts.fallbackWriters : [];

    if (!canUseApi || !fetchFn) {
      return Promise.resolve({
        query: q,
        writers: fallbackWriters,
        works: fallbackWorks,
        source: 'local'
      });
    }

    var params = new URLSearchParams();
    if (q) params.set('q', q);
    params.set('writerLimit', String(writerLimit));
    params.set('workLimit', String(workLimit));

    return safeJsonFetch(fetchFn, '/api/search?' + params.toString())
      .then(function (data) {
        var works = Array.isArray(data.works)
          ? data.works.map(mapApiWorkToFrontend).filter(Boolean)
          : [];
        var writers = Array.isArray(data.writers) ? data.writers : [];
        return {
          query: q,
          writers: writers,
          works: works,
          source: 'api'
        };
      })
      .catch(function () {
        return {
          query: q,
          writers: fallbackWriters,
          works: fallbackWorks,
          source: 'local'
        };
      });
  }

  return {
    mapApiWorkToFrontend: mapApiWorkToFrontend,
    mapApiShowcasesToFrontend: mapApiShowcasesToFrontend,
    mergeOwnedPostsWithRemote: mergeOwnedPostsWithRemote,
    loadLiveShowcases: loadLiveShowcases,
    loadLiveWorks: loadLiveWorks,
    loadLiveSearch: loadLiveSearch
  };
});
