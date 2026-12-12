'use strict';

const fs = require('fs');
const path = require('path');
const test = require('node:test');
const assert = require('node:assert/strict');

// Allow unit tests to run cleanly on fresh clones without a real .env file
const hasLocalEnv = fs.existsSync(path.resolve(process.cwd(), '.env'));
if (!hasLocalEnv) {
  process.env.SUPABASE_PROJECT_URL = process.env.SUPABASE_PROJECT_URL || 'https://example.supabase.co';
  process.env.SUPABASE_PUBLISHABLE_API_KEY = process.env.SUPABASE_PUBLISHABLE_API_KEY || 'test_publishable_key_placeholder';
  process.env.SUPABASE_SERCRET_API_KEY = process.env.SUPABASE_SERCRET_API_KEY || 'test_secret_key_placeholder';
}

const { getEnvConfig } = require('../../lib/env');
const { getSupabaseClient, getSupabaseSecretClient } = require('../../lib/supabaseClient');

test('getEnvConfig loads credentials safely once and freezes the object', () => {
  const first = getEnvConfig();
  const second = getEnvConfig();

  assert.strictEqual(first, second);
  assert.equal(Object.isFrozen(first), true);
  assert.ok(first.supabaseUrl.startsWith('https://'));
  assert.ok(first.publishableKey.length > 10);
  assert.ok(first.secretKey.length > 10);
});

test('Supabase clients strictly follow the Singleton pattern', () => {
  const pub1 = getSupabaseClient();
  const pub2 = getSupabaseClient();
  assert.strictEqual(pub1, pub2);

  const sec1 = getSupabaseSecretClient();
  const sec2 = getSupabaseSecretClient();
  assert.strictEqual(sec1, sec2);
  assert.notStrictEqual(pub1, sec1);
});
