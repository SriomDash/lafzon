'use strict';

const { createClient } = require('@supabase/supabase-js');
const { getEnvConfig } = require('./env');
const { DatabaseError } = require('./errors');

/**
 * Singleton Supabase client manager.
 * Guarantees only one stateless client instance is created per process/runtime.
 */
let publicClientInstance = null;
let secretClientInstance = null;

const STATELESS_OPTIONS = Object.freeze({
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false
  }
});

/**
 * Public read client (uses SUPABASE_PUBLISHABLE_API_KEY so RLS policies are enforced).
 */
function getSupabaseClient() {
  if (publicClientInstance) return publicClientInstance;

  const { supabaseUrl, publishableKey } = getEnvConfig();
  publicClientInstance = createClient(supabaseUrl, publishableKey, STATELESS_OPTIONS);
  return publicClientInstance;
}

/**
 * Privileged server client (lazy singleton using SUPABASE_SERCRET_API_KEY).
 * Reserved for future server-only write/admin tasks; public GET APIs use getSupabaseClient().
 */
function getSupabaseSecretClient() {
  if (secretClientInstance) return secretClientInstance;

  const { supabaseUrl, secretKey } = getEnvConfig();
  secretClientInstance = createClient(supabaseUrl, secretKey, STATELESS_OPTIONS);
  return secretClientInstance;
}

/**
 * Read-only connectivity check against the lookup table `literary_forms`.
 */
async function testSupabaseConnection() {
  try {
    const client = getSupabaseClient();
    const { data, error } = await client
      .from('literary_forms')
      .select('code, display_name, native_name')
      .order('code', { ascending: true });

    if (error) {
      throw new DatabaseError('Unable to reach Supabase database.');
    }

    return {
      connected: true,
      formsCount: Array.isArray(data) ? data.length : 0,
      forms: data || []
    };
  } catch (err) {
    if (err instanceof DatabaseError) throw err;
    throw new DatabaseError('Supabase connection check failed.');
  }
}

module.exports = {
  getSupabaseClient,
  getSupabaseSecretClient,
  testSupabaseConnection
};
