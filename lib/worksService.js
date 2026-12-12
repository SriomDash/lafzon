'use strict';

const { getSupabaseClient } = require('./supabaseClient');
const { DatabaseError, NotFoundError } = require('./errors');
const { sanitizeLikePattern } = require('./validators');

/**
 * Modular read-only query service for lafzon GET endpoints.
 * All reads flow through the singleton public Supabase client (RLS enforced).
 */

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
      items: data || [],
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
      work: workRes.data,
      dailyAnalytics: analyticsRes.data || []
    };
  } catch (err) {
    if (err instanceof DatabaseError || err instanceof NotFoundError) throw err;
    throw new DatabaseError('Unexpected error while fetching work details.');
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
          slides: shayariRes.data || []
        },
        {
          id: 'most-liked-ghazal',
          title: 'Most Liked Ghazal',
          formFilter: 'ghazal',
          slides: ghazalRes.data || []
        },
        {
          id: 'lafzon-choice',
          title: (collectionRes.data && collectionRes.data.title) || 'Lafzon Choice',
          subtitle: (collectionRes.data && collectionRes.data.subtitle) || '',
          formFilter: 'all',
          slides: lafzonChoiceSlides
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
      works: worksRes.data || []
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
        works: worksRes.data || []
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
      items: data || [],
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

module.exports = {
  fetchWorks,
  fetchWorkById,
  fetchShowcases,
  searchWritersAndWorks,
  fetchWriters
};
