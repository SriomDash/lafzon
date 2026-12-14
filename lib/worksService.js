'use strict';

const { getSupabaseClient } = require('./supabaseClient');
const { ValidationError, DatabaseError, NotFoundError } = require('./errors');
const { sanitizeLikePattern } = require('./validators');
const {
  slugifySegment,
  toPoetSlug,
  parseUrlFormType,
  toTitleSlug,
  buildWorkSharePath,
  buildWorkShareUrl
} = require('./slug');

/**
 * Modular read-only query service for lafzon GET endpoints.
 * All reads flow through the singleton public Supabase client (RLS enforced).
 */

/**
 * Attaches canonical share_path and share_url (<origin>/<poet>/<ghazal|nazm|sher>/<title>)
 * to any v_works_feed work row without mutating the original object.
 */
function attachShareLinks(row, poetFallback = '') {
  if (!row) return row;
  const poetRef = row.author_username || row.author_name || poetFallback;
  const sharePath = buildWorkSharePath({
    poet: poetRef,
    form: row.form_code,
    title: row.title,
    body: row.body || ''
  });
  return {
    ...row,
    share_path: sharePath,
    share_url: buildWorkShareUrl({
      poet: poetRef,
      form: row.form_code,
      title: row.title,
      body: row.body || ''
    })
  };
}

/**
 * Fetches published works from v_works_feed with filtering, search, sorting, and pagination.
 */
async function fetchWorks({ form = null, writer = '', q = '', sort = 'latest', limit = 20, offset = 0 } = {}) {
  try {
    const supabase = getSupabaseClient();
    let query = supabase
      .from('v_works_feed')
      .select('*', { count: 'exact' });

    if (form) {
      query = query.eq('form_code', form);
    }

    if (writer) {
      const safeWriter = sanitizeLikePattern(writer);
      query = query.or(`author_username.ilike.${safeWriter},author_name.ilike.${safeWriter}`);
    }

    if (q) {
      const safeQ = sanitizeLikePattern(q);
      query = query.or(`title.ilike.%${safeQ}%,body.ilike.%${safeQ}%,author_name.ilike.%${safeQ}%`);
    }

    if (sort === 'most_liked') {
      query = query.order('wah_count', { ascending: false }).order('created_at', { ascending: false });
    } else if (sort === 'most_viewed') {
      query = query.order('views_count', { ascending: false }).order('created_at', { ascending: false });
    } else {
      query = query.order('created_at', { ascending: false });
    }

    const { data, error, count } = await query.range(offset, offset + limit - 1);

    if (error) {
      throw new DatabaseError('Failed to fetch works from database.');
    }

    return {
      items: (data || []).map((row) => attachShareLinks(row)),
      pagination: {
        total: typeof count === 'number' ? count : (data ? data.length : 0),
        limit,
        offset
      }
    };
  } catch (err) {
    if (err instanceof DatabaseError) throw err;
    throw new DatabaseError('Unexpected error while fetching works.');
  }
}

/**
 * Fetches a single published work by UUID along with its last 30 days of daily analytics.
 */
async function fetchWorkById(id) {
  try {
    const supabase = getSupabaseClient();

    const [workRes, analyticsRes] = await Promise.all([
      supabase.from('v_works_feed').select('*').eq('id', id).maybeSingle(),
      supabase
        .from('work_analytics_daily')
        .select('metric_date, views_count, silence_reads_count, copies_count, shares_count, wahs_count')
        .eq('work_id', id)
        .order('metric_date', { ascending: false })
        .limit(30)
    ]);

    if (workRes.error) {
      throw new DatabaseError('Failed to fetch requested work.');
    }
    if (!workRes.data) {
      throw new NotFoundError('Work not found.');
    }
    if (analyticsRes.error) {
      throw new DatabaseError('Failed to fetch work analytics.');
    }

    return {
      work: attachShareLinks(workRes.data),
      dailyAnalytics: analyticsRes.data || []
    };
  } catch (err) {
    if (err instanceof DatabaseError || err instanceof NotFoundError) throw err;
    throw new DatabaseError('Unexpected error while fetching work details.');
  }
}

/**
 * Resolves a unique published work by its canonical permalink segments:
 * /<poet_name>/<ghazal|nazm|sher>/<title> along with its last 30 days of analytics.
 */
async function fetchWorkByPermalink({ poet, type, title }) {
  try {
    const supabase = getSupabaseClient();
    const formCode = parseUrlFormType(type);
    const targetPoetSlug = toPoetSlug(poet);
    const targetTitleSlug = slugifySegment(title, 96);

    const { data, error } = await supabase
      .from('v_works_feed')
      .select('*')
      .eq('form_code', formCode)
      .order('created_at', { ascending: false });

    if (error) {
      throw new DatabaseError('Failed to resolve requested work URL.');
    }

    const matched = (data || []).find((row) => {
      const matchesPoet =
        toPoetSlug(row.author_username) === targetPoetSlug ||
        toPoetSlug(row.author_name) === targetPoetSlug;
      if (!matchesPoet) return false;
      return toTitleSlug(row.title, row.body) === targetTitleSlug;
    });

    if (!matched) {
      throw new NotFoundError('Work not found for the requested URL.');
    }

    const analyticsRes = await supabase
      .from('work_analytics_daily')
      .select('metric_date, views_count, silence_reads_count, copies_count, shares_count, wahs_count')
      .eq('work_id', matched.id)
      .order('metric_date', { ascending: false })
      .limit(30);

    if (analyticsRes.error) {
      throw new DatabaseError('Failed to fetch work analytics.');
    }

    return {
      work: attachShareLinks(matched),
      dailyAnalytics: analyticsRes.data || []
    };
  } catch (err) {
    if (err instanceof ValidationError || err instanceof DatabaseError || err instanceof NotFoundError) throw err;
    throw new DatabaseError('Unexpected error while resolving work permalink.');
  }
}

/**
 * Fetches the 3 Home page showcases (5 slides each):
 * Most Liked Shayari, Most Liked Ghazal, and Lafzon Choice.
 */
async function fetchShowcases(slidesLimit = 5) {
  try {
    const supabase = getSupabaseClient();

    const [shayariRes, ghazalRes, collectionRes] = await Promise.all([
      supabase
        .from('v_works_feed')
        .select('*')
        .eq('form_code', 'shayari')
        .order('wah_count', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(slidesLimit),
      supabase
        .from('v_works_feed')
        .select('*')
        .eq('form_code', 'ghazal')
        .order('wah_count', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(slidesLimit),
      supabase
        .from('curated_collections')
        .select('id, slug, title, subtitle')
        .eq('slug', 'lafzon-choice')
        .eq('is_active', true)
        .maybeSingle()
    ]);

    if (shayariRes.error || ghazalRes.error || collectionRes.error) {
      throw new DatabaseError('Failed to fetch curated showcases.');
    }

    let lafzonChoiceSlides = [];
    if (collectionRes.data) {
      const itemsRes = await supabase
        .from('collection_items')
        .select('position, work_id')
        .eq('collection_id', collectionRes.data.id)
        .order('position', { ascending: true })
        .limit(slidesLimit);

      if (itemsRes.error) {
        throw new DatabaseError('Failed to fetch Lafzon Choice collection items.');
      }

      const orderedIds = (itemsRes.data || []).map((row) => row.work_id);
      if (orderedIds.length > 0) {
        const worksRes = await supabase
          .from('v_works_feed')
          .select('*')
          .in('id', orderedIds);

        if (worksRes.error) {
          throw new DatabaseError('Failed to hydrate Lafzon Choice works.');
        }

        const byId = new Map((worksRes.data || []).map((w) => [w.id, w]));
        lafzonChoiceSlides = orderedIds.map((wid) => byId.get(wid)).filter(Boolean);
      }
    }

    return {
      showcases: [
        {
          id: 'most-liked-shayari',
          title: 'Most Liked Shayari',
          formFilter: 'shayari',
          slides: (shayariRes.data || []).map((row) => attachShareLinks(row))
        },
        {
          id: 'most-liked-ghazal',
          title: 'Most Liked Ghazal',
          formFilter: 'ghazal',
          slides: (ghazalRes.data || []).map((row) => attachShareLinks(row))
        },
        {
          id: 'lafzon-choice',
          title: (collectionRes.data && collectionRes.data.title) || 'Lafzon Choice',
          subtitle: (collectionRes.data && collectionRes.data.subtitle) || '',
          formFilter: 'all',
          slides: lafzonChoiceSlides.map((row) => attachShareLinks(row))
        }
      ]
    };
  } catch (err) {
    if (err instanceof DatabaseError) throw err;
    throw new DatabaseError('Unexpected error while loading showcases.');
  }
}

/**
 * Live search returning matching independent writers and published works in parallel.
 */
async function searchWritersAndWorks(q, writerLimit = 5, workLimit = 8) {
  try {
    const supabase = getSupabaseClient();
    const safeQ = sanitizeLikePattern(q);

    let writersQuery = supabase
      .from('profiles')
      .select('id, username, pen_name, bio, avatar_url, is_verified')
      .order('created_at', { ascending: false })
      .limit(writerLimit);

    let worksQuery = supabase
      .from('v_works_feed')
      .select('id, form_code, form_label, script_code, title, body, author_username, author_name, wah_count, created_at')
      .order('wah_count', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(workLimit);

    if (safeQ) {
      writersQuery = writersQuery.or(`pen_name.ilike.%${safeQ}%,username.ilike.%${safeQ}%`);
      worksQuery = worksQuery.or(`title.ilike.%${safeQ}%,body.ilike.%${safeQ}%,author_name.ilike.%${safeQ}%`);
    }

    const [writersRes, worksRes] = await Promise.all([writersQuery, worksQuery]);

    if (writersRes.error || worksRes.error) {
      throw new DatabaseError('Search query failed.');
    }

    return {
      query: q,
      writers: writersRes.data || [],
      works: (worksRes.data || []).map((row) => attachShareLinks(row))
    };
  } catch (err) {
    if (err instanceof DatabaseError) throw err;
    throw new DatabaseError('Unexpected error while searching.');
  }
}

/**
 * Fetches independent writers directory or a single writer profile with their works.
 */
async function fetchWriters({ username = '', q = '', limit = 20, offset = 0 } = {}) {
  try {
    const supabase = getSupabaseClient();

    if (username) {
      const profileRes = await supabase
        .from('profiles')
        .select('id, username, pen_name, bio, avatar_url, is_verified, created_at')
        .ilike('username', sanitizeLikePattern(username))
        .maybeSingle();

      if (profileRes.error) {
        throw new DatabaseError('Failed to fetch writer profile.');
      }
      if (!profileRes.data) {
        throw new NotFoundError('Writer profile not found.');
      }

      const worksRes = await supabase
        .from('v_works_feed')
        .select('*')
        .eq('author_id', profileRes.data.id)
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (worksRes.error) {
        throw new DatabaseError('Failed to fetch writer works.');
      }

      return {
        writer: profileRes.data,
        works: (worksRes.data || []).map((row) => attachShareLinks(row, profileRes.data.username))
      };
    }

    let query = supabase
      .from('profiles')
      .select('id, username, pen_name, bio, avatar_url, is_verified, created_at', { count: 'exact' })
      .order('created_at', { ascending: false });

    if (q) {
      const safeQ = sanitizeLikePattern(q);
      query = query.or(`pen_name.ilike.%${safeQ}%,username.ilike.%${safeQ}%`);
    }

    const { data, error, count } = await query.range(offset, offset + limit - 1);
    if (error) {
      throw new DatabaseError('Failed to fetch writers directory.');
    }

    return {
      items: (data || []).map((row) => attachShareLinks(row)),
      pagination: {
        total: typeof count === 'number' ? count : (data ? data.length : 0),
        limit,
        offset
      }
    };
  } catch (err) {
    if (err instanceof DatabaseError || err instanceof NotFoundError) throw err;
    throw new DatabaseError('Unexpected error while fetching writers.');
  }
}

/**
 * Projects a v_works_feed row into a lightweight writing index entry (strictly omitting body).
 */
function toWritingIndexEntry(row, poetRef = '') {
  const poetKey = poetRef || row.author_username || row.author_name || '';
  const sharePath = buildWorkSharePath({
    poet: poetKey,
    form: row.form_code,
    title: row.title
  });
  return {
    id: row.id,
    title: row.title || 'Untitled Verse',
    form_code: row.form_code,
    form_label: row.form_label,
    script_code: row.script_code,
    wah_count: typeof row.wah_count === 'number' ? row.wah_count : 0,
    views_count: typeof row.views_count === 'number' ? row.views_count : 0,
    created_at: row.created_at,
    share_path: sharePath,
    share_url: buildWorkShareUrl({
      poet: poetKey,
      form: row.form_code,
      title: row.title
    })
  };
}

/**
 * Formats a poet profile dossier containing only identity, portrait, description,
 * and a clickable index of their writings (without full poem bodies).
 */
function toPoetDossier(profile, writings) {
  return {
    id: profile.id,
    username: profile.username,
    pen_name: profile.pen_name,
    avatar_url: profile.avatar_url || null,
    bio: profile.bio || '',
    is_verified: Boolean(profile.is_verified),
    writings_count: writings.length,
    writings
  };
}

const WRITING_INDEX_COLUMNS = 'id, author_id, form_code, form_label, script_code, title, wah_count, views_count, created_at';

/**
 * Searches poets by name/username and returns each poet's name, image, description,
 * and clickable list of writings (titles & metadata only — never full writing bodies).
 * Readers click any writing ID and call GET /api/work?id=<uuid> to read it in detail.
 */
async function searchPoetsWithWritingsIndex({ q = '', username = '', form = null, limit = 10, offset = 0 } = {}) {
  try {
    const supabase = getSupabaseClient();

    if (username) {
      const safeUser = sanitizeLikePattern(username);
      const profileRes = await supabase
        .from('profiles')
        .select('id, username, pen_name, avatar_url, bio, is_verified, created_at')
        .or(`username.ilike.${safeUser},pen_name.ilike.${safeUser}`)
        .limit(1)
        .maybeSingle();

      if (profileRes.error) {
        throw new DatabaseError('Failed to fetch poet profile.');
      }
      if (!profileRes.data) {
        throw new NotFoundError('Poet not found.');
      }

      let worksQuery = supabase
        .from('v_works_feed')
        .select(WRITING_INDEX_COLUMNS)
        .eq('author_id', profileRes.data.id)
        .order('wah_count', { ascending: false })
        .order('created_at', { ascending: false });

      if (form) {
        worksQuery = worksQuery.eq('form_code', form);
      }

      const worksRes = await worksQuery;
      if (worksRes.error) {
        throw new DatabaseError('Failed to fetch poet writings list.');
      }

      const writings = (worksRes.data || []).map((row) => toWritingIndexEntry(row, profileRes.data.username));
      return {
        poet: toPoetDossier(profileRes.data, writings)
      };
    }

    let profilesQuery = supabase
      .from('profiles')
      .select('id, username, pen_name, avatar_url, bio, is_verified, created_at')
      .order('is_verified', { ascending: false })
      .order('pen_name', { ascending: true })
      .limit(100);

    if (q) {
      const safeQ = sanitizeLikePattern(q);
      profilesQuery = profilesQuery.or(`pen_name.ilike.%${safeQ}%,username.ilike.%${safeQ}%`);
    }

    const profilesRes = await profilesQuery;
    if (profilesRes.error) {
      throw new DatabaseError('Failed to search poet profiles.');
    }

    const matchedProfiles = profilesRes.data || [];
    if (matchedProfiles.length === 0) {
      return {
        query: q,
        poets: [],
        pagination: { total: 0, limit, offset }
      };
    }

    const profileIds = matchedProfiles.map((p) => p.id);
    let worksQuery = supabase
      .from('v_works_feed')
      .select(WRITING_INDEX_COLUMNS)
      .in('author_id', profileIds)
      .order('wah_count', { ascending: false })
      .order('created_at', { ascending: false });

    if (form) {
      worksQuery = worksQuery.eq('form_code', form);
    }

    const worksRes = await worksQuery;
    if (worksRes.error) {
      throw new DatabaseError('Failed to fetch writings index for matching poets.');
    }

    const profileById = new Map(matchedProfiles.map((p) => [p.id, p]));
    const writingsByAuthor = new Map();
    for (const row of worksRes.data || []) {
      const owner = profileById.get(row.author_id);
      const list = writingsByAuthor.get(row.author_id) || [];
      list.push(toWritingIndexEntry(row, owner ? owner.username : ''));
      writingsByAuthor.set(row.author_id, list);
    }

    // Exclude reader-only accounts that have no published writings
    const poetsWithWritings = matchedProfiles
      .filter((p) => (writingsByAuthor.get(p.id) || []).length > 0)
      .map((p) => toPoetDossier(p, writingsByAuthor.get(p.id)));

    const paged = poetsWithWritings.slice(offset, offset + limit);

    return {
      query: q,
      poets: paged,
      pagination: {
        total: poetsWithWritings.length,
        limit,
        offset
      }
    };
  } catch (err) {
    if (err instanceof DatabaseError || err instanceof NotFoundError) throw err;
    throw new DatabaseError('Unexpected error while searching poets.');
  }
}

module.exports = {
  fetchWorks,
  fetchWorkById,
  fetchWorkByPermalink,
  fetchShowcases,
  searchWritersAndWorks,
  fetchWriters,
  searchPoetsWithWritingsIndex
};
