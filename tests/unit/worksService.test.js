'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { ValidationError, DatabaseError, NotFoundError } = require('../../lib/errors');

/**
 * Creates a fluent mock Supabase query builder that resolves to a preset response.
 */
function createChain(result) {
  const chain = {
    select: () => chain,
    eq: () => chain,
    or: () => chain,
    in: () => chain,
    ilike: () => chain,
    order: () => chain,
    limit: () => chain,
    range: () => Promise.resolve(result),
    maybeSingle: () => Promise.resolve(result),
    then: (onFulfilled, onRejected) => Promise.resolve(result).then(onFulfilled, onRejected)
  };
  return chain;
}

function loadServiceWithMockClient(fromImpl) {
  const clientPath = require.resolve('../../lib/supabaseClient');
  const servicePath = require.resolve('../../lib/worksService');

  const origClient = require.cache[clientPath];
  const origService = require.cache[servicePath];

  require.cache[clientPath] = {
    id: clientPath,
    filename: clientPath,
    loaded: true,
    exports: {
      getSupabaseClient: () => ({ from: fromImpl })
    }
  };
  delete require.cache[servicePath];

  const service = require('../../lib/worksService');

  function restore() {
    if (origClient) require.cache[clientPath] = origClient;
    else delete require.cache[clientPath];
    if (origService) require.cache[servicePath] = origService;
    else delete require.cache[servicePath];
  }

  return { service, restore };
}

test('worksService.fetchWorks returns paginated items and handles DB error', async () => {
  const { service, restore } = loadServiceWithMockClient(() =>
    createChain({ data: [{ id: '1', form_code: 'ghazal', title: 'Test' }], error: null, count: 1 })
  );
  try {
    const out = await service.fetchWorks({ form: 'ghazal', writer: 'ghalib', q: 'dil', sort: 'most_liked', limit: 5, offset: 0 });
    assert.equal(out.items.length, 1);
    assert.equal(out.pagination.total, 1);
  } finally {
    restore();
  }

  const failing = loadServiceWithMockClient(() => createChain({ data: null, error: { message: 'boom' } }));
  try {
    await assert.rejects(() => failing.service.fetchWorks({ sort: 'most_viewed' }), DatabaseError);
  } finally {
    failing.restore();
  }
});

test('worksService.fetchWorkById returns work + analytics and throws NotFoundError on null', async () => {
  const ok = loadServiceWithMockClient((table) => {
    if (table === 'v_works_feed') return createChain({ data: { id: 'w1', title: 'Ghazal' }, error: null });
    return createChain({ data: [{ metric_date: '2026-12-12', views_count: 50 }], error: null });
  });
  try {
    const res = await ok.service.fetchWorkById('w1');
    assert.equal(res.work.id, 'w1');
    assert.equal(res.dailyAnalytics.length, 1);
  } finally {
    ok.restore();
  }

  const missing = loadServiceWithMockClient(() => createChain({ data: null, error: null }));
  try {
    await assert.rejects(() => missing.service.fetchWorkById('missing'), NotFoundError);
  } finally {
    missing.restore();
  }
});

test('worksService.fetchShowcases hydrates all 3 shelves including Lafzon Choice ordering', async () => {
  const ok = loadServiceWithMockClient((table) => {
    if (table === 'curated_collections') {
      return createChain({ data: { id: 'c1', slug: 'lafzon-choice', title: 'Lafzon Choice', subtitle: 'Curated' }, error: null });
    }
    if (table === 'collection_items') {
      return createChain({ data: [{ position: 1, work_id: 'w2' }, { position: 2, work_id: 'w1' }], error: null });
    }
    return createChain({ data: [{ id: 'w1', title: 'One' }, { id: 'w2', title: 'Two' }], error: null });
  });
  try {
    const res = await ok.service.fetchShowcases(5);
    assert.equal(res.showcases.length, 3);
    assert.deepEqual(res.showcases[2].slides.map((s) => s.id), ['w2', 'w1']);
  } finally {
    ok.restore();
  }
});

test('worksService.searchWritersAndWorks and fetchWriters handle results and 404 cleanly', async () => {
  const ok = loadServiceWithMockClient((table) => {
    if (table === 'profiles') {
      return createChain({ data: [{ id: 'p1', username: 'gulzar', pen_name: 'Gulzar' }], error: null, count: 1 });
    }
    return createChain({ data: [{ id: 'w1', title: 'Kitaabein' }], error: null, count: 1 });
  });
  try {
    const searchRes = await ok.service.searchWritersAndWorks('gulzar', 5, 5);
    assert.equal(searchRes.writers.length, 1);
    assert.equal(searchRes.works.length, 1);

    const dirRes = await ok.service.fetchWriters({ q: 'gulzar', limit: 10, offset: 0 });
    assert.equal(dirRes.items.length, 1);
  } finally {
    ok.restore();
  }

  const single = loadServiceWithMockClient((table) => {
    if (table === 'profiles') return createChain({ data: { id: 'p1', username: 'gulzar' }, error: null });
    return createChain({ data: [{ id: 'w1' }], error: null });
  });
  try {
    const oneRes = await single.service.fetchWriters({ username: 'gulzar' });
    assert.equal(oneRes.writer.username, 'gulzar');
    assert.equal(oneRes.works.length, 1);
  } finally {
    single.restore();
  }

  const notFound = loadServiceWithMockClient(() => createChain({ data: null, error: null }));
  try {
    await assert.rejects(() => notFound.service.fetchWriters({ username: 'nobody' }), NotFoundError);
  } finally {
    notFound.restore();
  }
});

test('worksService.fetchWorkByPermalink resolves ghazal/nazm/sher URLs and handles 404, 400, and DB errors', async () => {
  const ok = loadServiceWithMockClient((table) => {
    if (table === 'v_works_feed') {
      return createChain({
        data: [
          {
            id: 'w-ghalib',
            author_username: 'mirza_ghalib',
            author_name: 'Mirza Ghalib',
            form_code: 'ghazal',
            title: 'Dil-e-Naadaan',
            body: 'Dil-e-naadaan tujhe hua kya hai'
          }
        ],
        error: null
      });
    }
    return createChain({ data: [{ metric_date: '2026-12-14', views_count: 12 }], error: null });
  });
  try {
    const res = await ok.service.fetchWorkByPermalink({
      poet: 'mirza-ghalib',
      type: 'ghazal',
      title: 'dil-e-naadaan'
    });
    assert.equal(res.work.id, 'w-ghalib');
    assert.equal(res.work.share_url, 'https://lafzon.in/mirza-ghalib/ghazal/dil-e-naadaan');
    assert.equal(res.dailyAnalytics.length, 1);

    await assert.rejects(
      () => ok.service.fetchWorkByPermalink({ poet: 'mirza-ghalib', type: 'ghazal', title: 'nonexistent-title' }),
      NotFoundError
    );
    await assert.rejects(
      () => ok.service.fetchWorkByPermalink({ poet: 'mirza-ghalib', type: 'haiku', title: 'dil-e-naadaan' }),
      ValidationError
    );
  } finally {
    ok.restore();
  }

  const failing = loadServiceWithMockClient(() => createChain({ data: null, error: { message: 'db error' } }));
  try {
    await assert.rejects(
      () => failing.service.fetchWorkByPermalink({ poet: 'mirza-ghalib', type: 'sher', title: 'test' }),
      DatabaseError
    );
  } finally {
    failing.restore();
  }
});
