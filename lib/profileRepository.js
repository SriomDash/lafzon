'use strict';

const { getSupabaseClient, getSupabaseSecretClient } = require('./supabaseClient');
const { DatabaseError } = require('./errors');
const { sanitizeLikePattern } = require('./validators');

/**
 * SRP: Supabase data-access repository for writer profile studio operations.
 * Isolated from HTTP and validation concerns so services remain pure & testable.
 */
const PROFILE_COLUMNS = 'id, username, pen_name, bio, avatar_url, is_verified, created_at';

function isMissingRelationError(error) {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return code === '42P01' || code === 'PGRST205' || msg.includes('could not find the table') || msg.includes('does not exist');
}

function createProfileRepository(options = {}) {
  const getPublic = options.getPublicClient || getSupabaseClient;
  const getAdmin = options.getAdminClient || getSupabaseSecretClient;

  return {
    async findProfileById(userId) {
      const { data, error } = await getPublic()
        .from('profiles')
        .select(PROFILE_COLUMNS)
        .eq('id', userId)
        .maybeSingle();

      if (error) throw new DatabaseError('Failed to fetch writer profile.');
      return data || null;
    },

    async findProfileByUsername(username) {
      const safe = sanitizeLikePattern(username);
      const { data, error } = await getPublic()
        .from('profiles')
        .select('id, username, pen_name')
        .ilike('username', safe)
        .limit(1)
        .maybeSingle();

      if (error) throw new DatabaseError('Failed to check username availability.');
      return data || null;
    },

    async updateProfileFields(userId, fields) {
      const { data, error } = await getAdmin()
        .from('profiles')
        .update(fields)
        .eq('id', userId)
        .select(PROFILE_COLUMNS)
        .maybeSingle();

      if (error) {
        if (String(error.code || '') === '23505') {
          return { conflict: true, data: null };
        }
        throw new DatabaseError('Failed to update writer profile.');
      }
      return { conflict: false, data: data || null };
    },

    async findPublishedWorksByAuthor(authorId, limit = 50, offset = 0) {
      const { data, error, count } = await getPublic()
        .from('v_works_feed')
        .select('*', { count: 'exact' })
        .eq('author_id', authorId)
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) throw new DatabaseError('Failed to fetch published writings.');
      return {
        items: data || [],
        total: typeof count === 'number' ? count : (data ? data.length : 0)
      };
    },

    async createPublishedWork(authorId, { form_code, script_code, title, body }) {
      const admin = getAdmin();
      const { data: inserted, error: insertError } = await admin
        .from('works')
        .insert({
          author_id: authorId,
          form_code,
          script_code,
          title,
          body,
          status: 'published'
        })
        .select('id, author_id, form_code, script_code, title, body, status, created_at')
        .single();

      if (insertError || !inserted) {
        throw new DatabaseError('Failed to publish writing.');
      }

      const { data: hydrated } = await getPublic()
        .from('v_works_feed')
        .select('*')
        .eq('id', inserted.id)
        .maybeSingle();

      if (hydrated) return hydrated;

      const { data: profile } = await getPublic()
        .from('profiles')
        .select('username, pen_name, avatar_url')
        .eq('id', authorId)
        .maybeSingle();

      return {
        ...inserted,
        author_username: (profile && profile.username) || '',
        author_name: (profile && profile.pen_name) || 'Writer',
        author_avatar_url: (profile && profile.avatar_url) || null,
        wah_count: 0,
        views_count: 0
      };
    },

    async deletePublishedWork(authorId, workId) {
      const { data, error } = await getAdmin()
        .from('works')
        .delete()
        .eq('id', workId)
        .eq('author_id', authorId)
        .select('id');

      if (error) {
        throw new DatabaseError('Failed to remove published writing.');
      }
      return Boolean(data && data.length > 0);
    },

    /**
     * Reads saved writings from `saved_works` if the table exists.
     * Falls back seamlessly to the writer's applauded works in `work_wahs`
     * so the Saved tab always works live without requiring a schema migration.
     */
    async findSavedWorksByUser(userId, limit = 50, offset = 0) {
      const publicClient = getPublic();
      const savedRes = await publicClient
        .from('saved_works')
        .select('work_id, created_at', { count: 'exact' })
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      let source = 'saved_works';
      let rows = [];
      let total = 0;

      if (!savedRes.error) {
        rows = savedRes.data || [];
        total = typeof savedRes.count === 'number' ? savedRes.count : rows.length;
      } else if (isMissingRelationError(savedRes.error)) {
        source = 'work_wahs';
        const wahRes = await publicClient
          .from('work_wahs')
          .select('work_id, created_at', { count: 'exact' })
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .range(offset, offset + limit - 1);

        if (wahRes.error) {
          throw new DatabaseError('Failed to fetch saved writings.');
        }
        rows = wahRes.data || [];
        total = typeof wahRes.count === 'number' ? wahRes.count : rows.length;
      } else {
        throw new DatabaseError('Failed to fetch saved writings.');
      }

      const workIds = rows.map((r) => r.work_id).filter(Boolean);
      if (workIds.length === 0) {
        return { items: [], total, source };
      }

      const worksRes = await publicClient
        .from('v_works_feed')
        .select('*')
        .in('id', workIds);

      if (worksRes.error) {
        throw new DatabaseError('Failed to hydrate saved writings.');
      }

      const byId = new Map((worksRes.data || []).map((w) => [w.id, w]));
      const ordered = rows
        .map((r) => {
          const w = byId.get(r.work_id);
          return w ? { ...w, saved_at: r.created_at } : null;
        })
        .filter(Boolean);

      return { items: ordered, total, source };
    },

    async saveWorkForUser(userId, workId) {
      const admin = getAdmin();
      const savedRes = await admin
        .from('saved_works')
        .upsert({ user_id: userId, work_id: workId }, { onConflict: 'user_id,work_id' });

      if (!savedRes.error) return { saved: true, source: 'saved_works' };

      if (isMissingRelationError(savedRes.error)) {
        const wahRes = await admin
          .from('work_wahs')
          .upsert({ user_id: userId, work_id: workId }, { onConflict: 'user_id,work_id' });
        if (wahRes.error) throw new DatabaseError('Failed to save writing.');
        return { saved: true, source: 'work_wahs' };
      }

      throw new DatabaseError('Failed to save writing.');
    },

    async unsaveWorkForUser(userId, workId) {
      const admin = getAdmin();
      const savedRes = await admin
        .from('saved_works')
        .delete()
        .eq('user_id', userId)
        .eq('work_id', workId);

      if (!savedRes.error) return { saved: false, source: 'saved_works' };

      if (isMissingRelationError(savedRes.error)) {
        const wahRes = await admin
          .from('work_wahs')
          .delete()
          .eq('user_id', userId)
          .eq('work_id', workId);
        if (wahRes.error) throw new DatabaseError('Failed to remove saved writing.');
        return { saved: false, source: 'work_wahs' };
      }

      throw new DatabaseError('Failed to remove saved writing.');
    }
  };
}

module.exports = {
  PROFILE_COLUMNS,
  isMissingRelationError,
  createProfileRepository
};
