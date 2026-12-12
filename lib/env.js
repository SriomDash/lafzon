'use strict';

const fs = require('fs');
const path = require('path');

/**
 * Safe one-time environment loader.
 * Reads process.env first (for Vercel/hosting) and falls back to local .env once.
 * Never logs or exposes credential values in error messages.
 */
let cachedConfig = null;
let envFileLoaded = false;

function loadDotEnvOnce() {
  if (envFileLoaded) return;
  envFileLoaded = true;

  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;

  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;

    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();

    // Strip matching single or double quotes around values
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    // Do not overwrite variables already injected by the host environment
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

/**
 * Returns a frozen, validated configuration object loaded once per runtime.
 */
function getEnvConfig() {
  if (cachedConfig) return cachedConfig;

  loadDotEnvOnce();

  const supabaseUrl = (process.env.SUPABASE_PROJECT_URL || '').trim();
  const publishableKey = (process.env.SUPABASE_PUBLISHABLE_API_KEY || '').trim();
  const secretKey = (
    process.env.SUPABASE_SERCRET_API_KEY ||
    process.env.SUPABASE_SECRET_API_KEY ||
    ''
  ).trim();

  const missing = [];
  if (!supabaseUrl) missing.push('SUPABASE_PROJECT_URL');
  if (!publishableKey) missing.push('SUPABASE_PUBLISHABLE_API_KEY');
  if (!secretKey) missing.push('SUPABASE_SERCRET_API_KEY');

  if (missing.length > 0) {
    throw new Error(`Missing required environment variable(s): ${missing.join(', ')}`);
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(supabaseUrl);
  } catch {
    throw new Error('SUPABASE_PROJECT_URL is not a valid URL.');
  }

  if (parsedUrl.protocol !== 'https:') {
    throw new Error('SUPABASE_PROJECT_URL must use https://.');
  }

  cachedConfig = Object.freeze({
    supabaseUrl,
    publishableKey,
    secretKey
  });

  return cachedConfig;
}

module.exports = {
  getEnvConfig
};
