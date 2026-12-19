'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { DatabaseError, NotFoundError } = require('../../lib/errors');

/**
 * Fluent mock Supabase query builder for isolated poet-dossier unit tests.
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

test('searchPoetsWithWritingsIndex returns poet identity, bio, image & writing titles ONLY (no body)', async () => {
  const capturedSelects = [];
  const mock = loadServiceWithMockClient((table) => {
    if (table === 'profiles') {
      return createChain({
        data: [
          {
            id: 'p-ghalib',
            username: 'mirza_ghalib',
            pen_name: 'Mirza Ghalib',
            avatar_url: 'https://lafzon.in/assets/ghalib.jpg',
            bio: 'Preeminent Urdu and Persian poet of Delhi.',
            is_verified: true
          },
          {
            id: 'p-reader',
            username: 'reader_01',
            pen_name: 'Reader 1',
            avatar_url: null,
            bio: '',
            is_verified: false
          }
        ],
        error: null
      });
    }

    const base = createChain({
      data: [
        {
          id: 'w-1',
          author_id: 'p-ghalib',
          form_code: 'ghazal',
          form_label: 'Ghazal',
          script_code: 'hi',
          title: 'Hazaaron Khwahishein Aisi',
          body: 'SHOULD_NEVER_LEAK_INTO_INDEX',
          wah_count: 412,
          views_count: 980,
          created_at: '2026-12-10T10:00:00Z'
        }
      ],
      error: null
    });
    const origSelect = base.select;
    base.select = (cols) => {
      capturedSelects.push(cols);
      return origSelect(cols);
    };
    return base;
  });

  try {
    const res = await mock.service.searchPoetsWithWritingsIndex({ q: 'ghalib', form: 'ghazal', limit: 10, offset: 0 });
    assert.equal(res.query, 'ghalib');
    // Reader-only profile with 0 writings must be excluded
    assert.equal(res.poets.length, 1);
    assert.equal(res.pagination.total, 1);

    const poet = res.poets[0];
    assert.equal(poet.pen_name, 'Mirza Ghalib');
    assert.equal(poet.avatar_url, 'https://lafzon.in/assets/ghalib.jpg');
    assert.equal(poet.bio, 'Preeminent Urdu and Persian poet of Delhi.');
    assert.equal(poet.is_verified, true);
    assert.equal(poet.writings_count, 1);
    assert.equal(poet.writings.length, 1);

    // Strictly ensure writing body is omitted from both SQL select and returned object
    assert.equal(capturedSelects.some((c) => /\bbody\b/.test(c)), false);
    assert.equal('body' in poet.writings[0], false);
    assert.equal(poet.writings[0].title, 'Hazaaron Khwahishein Aisi');
  } finally {
    mock.restore();
  }
});

test('searchPoetsWithWritingsIndex returns empty poets list when no profile matches q', async () => {
  const mock = loadServiceWithMockClient(() => createChain({ data: [], error: null }));
  try {
    const res = await mock.service.searchPoetsWithWritingsIndex({ q: 'unknown_poet', limit: 10, offset: 0 });
    assert.deepEqual(res.poets, []);
    assert.equal(res.pagination.total, 0);
  } finally {
    mock.restore();
  }
});

test('searchPoetsWithWritingsIndex supports single poet lookup by username and throws NotFoundError', async () => {
  const ok = loadServiceWithMockClient((table) => {
    if (table === 'profiles') {
      return createChain({
        data: {
          id: 'p-gulzar',
          username: 'gulzar',
          pen_name: 'Gulzar',
          avatar_url: null,
          bio: 'Poet, lyricist, and storyteller.',
          is_verified: true
        },
        error: null
      });
    }
    return createChain({
      data: [
        {
          id: 'w-g1',
          author_id: 'p-gulzar',
          form_code: 'nazm',
          form_label: 'Nazm',
          script_code: 'hi',
          title: 'Kitaabein',
          wah_count: 344,
          views_count: 510,
          created_at: '2026-12-10T10:00:00Z'
        }
      ],
      error: null
    });
  });

  try {
    const res = await ok.service.searchPoetsWithWritingsIndex({ username: 'gulzar', form: 'nazm' });
    assert.equal(res.poet.pen_name, 'Gulzar');
    assert.equal(res.poet.avatar_url, null);
    assert.equal(res.poet.bio, 'Poet, lyricist, and storyteller.');
    assert.equal(res.poet.writings_count, 1);
    assert.equal('body' in res.poet.writings[0], false);
  } finally {
    ok.restore();
  }

  const missing = loadServiceWithMockClient(() => createChain({ data: null, error: null }));
  try {
    await assert.rejects(
      () => missing.service.searchPoetsWithWritingsIndex({ username: 'nonexistent' }),
      NotFoundError
    );
  } finally {
    missing.restore();
  }
});

test('searchPoetsWithWritingsIndex wraps Supabase query errors into DatabaseError', async () => {
  const failProfiles = loadServiceWithMockClient(() => createChain({ data: null, error: { message: 'db down' } }));
  try {
    await assert.rejects(() => failProfiles.service.searchPoetsWithWritingsIndex({ q: 'faiz' }), DatabaseError);
    await assert.rejects(() => failProfiles.service.searchPoetsWithWritingsIndex({ username: 'faiz' }), DatabaseError);
  } finally {
    failProfiles.restore();
  }

  const failWorks = loadServiceWithMockClient((table) => {
    if (table === 'profiles') {
      return createChain({
        data: [{ id: 'p1', username: 'faiz', pen_name: 'Faiz', avatar_url: null, bio: 'Poet', is_verified: true }],
        error: null
      });
    }
    return createChain({ data: null, error: { message: 'works error' } });
  });
  try {
    await assert.rejects(() => failWorks.service.searchPoetsWithWritingsIndex({ q: 'faiz' }), DatabaseError);
  } finally {
    failWorks.restore();
  }

  const failSingleWorks = loadServiceWithMockClient((table) => {
    if (table === 'profiles') {
      return createChain({
        data: { id: 'p1', username: 'faiz', pen_name: 'Faiz', avatar_url: null, bio: 'Poet', is_verified: true },
        error: null
      });
    }
    return createChain({ data: null, error: { message: 'works error' } });
  });
  try {
    await assert.rejects(() => failSingleWorks.service.searchPoetsWithWritingsIndex({ username: 'faiz' }), DatabaseError);
  } finally {
    failSingleWorks.restore();
  }
});

test('searchPoetsWithWritingsIndex resolves normalized handles, includes real 0-work writers in ?q=, and returns per-poet counts', async () => {
  const sriomProfile = {
    id: 'p-sriom',
    username: 'sriomdash04_0113',
    pen_name: 'sriom.dash04',
    avatar_url: 'https://lh3.googleusercontent.com/sriom.jpg',
    bio: 'A new writer',
    is_verified: false,
    created_at: '2026-12-19T14:41:01Z'
  };
  const dummyReader = {
    id: 'p-reader',
    username: 'reader_09_abcd',
    pen_name: 'Reader 9',
    avatar_url: null,
    bio: '',
    is_verified: false
  };

  let profilesCall = 0;
  const fallbackMock = loadServiceWithMockClient((table) => {
    if (table === 'profiles') {
      profilesCall += 1;
      // First call (exact ilike) misses; second call (candidate fallback) returns sriom + dummy reader
      if (profilesCall === 1) return createChain({ data: null, error: null });
      return createChain({ data: [dummyReader, sriomProfile], error: null });
    }
    return createChain({ data: [], error: null });
  });

  try {
    const res = await fallbackMock.service.searchPoetsWithWritingsIndex({ username: 'sriom_dash04' });
    assert.equal(res.poet.pen_name, 'sriom.dash04');
    assert.equal(res.poet.username, 'sriomdash04_0113');
    assert.equal(res.poet.created_at, '2026-12-19T14:41:01Z');
    assert.deepEqual(res.poet.counts, { all: 0, ghazal: 0, shayari: 0, nazm: 0 });
  } finally {
    fallbackMock.restore();
  }

  // In ?q= search, real 0-work writer appears while reader_* dummy accounts stay excluded
  const searchMock = loadServiceWithMockClient((table) => {
    if (table === 'profiles') return createChain({ data: [dummyReader, sriomProfile], error: null });
    return createChain({ data: [], error: null });
  });
  try {
    const res = await searchMock.service.searchPoetsWithWritingsIndex({ q: 'sriom' });
    assert.equal(res.poets.length, 1);
    assert.equal(res.poets[0].pen_name, 'sriom.dash04');
    assert.deepEqual(res.poets[0].counts, { all: 0, ghazal: 0, shayari: 0, nazm: 0 });
  } finally {
    searchMock.restore();
  }
});
