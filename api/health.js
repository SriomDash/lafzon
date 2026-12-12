'use strict';

const { withGetHandler } = require('../lib/withApiHandler');
const { testSupabaseConnection } = require('../lib/supabaseClient');

/**
 * GET /api/health
 * Verifies live read-only connectivity to Supabase via the singleton client.
 */
module.exports = withGetHandler(
  async () => {
    const status = await testSupabaseConnection();
    return {
      service: 'lafzon-api',
      database: 'supabase',
      connected: status.connected,
      literaryFormsLoaded: status.formsCount,
      timestamp: new Date().toISOString()
    };
  },
  { bucket: 'health', limit: 30, windowMs: 60 * 1000 }
);
