'use strict';

const fs = require('fs');
const path = require('path');

/**
 * Installs a local Git pre-push hook (.git/hooks/pre-push).
 * Runs `node tests/run-all.js` automatically before every `git push`
 * and aborts the push if any lint, format, unit, integration, latency,
 * or >70% coverage check fails.
 */
const ROOT = path.resolve(__dirname, '..');
const HOOK_PATH = path.join(ROOT, '.git', 'hooks', 'pre-push');

const HOOK_SCRIPT = [
  '#!/bin/sh',
  '# Auto-generated local lafzon pre-push quality & >70% coverage gate',
  'echo "[pre-push] Running lafzon independent test & quality gate..."',
  'node tests/run-all.js',
  'STATUS=$?',
  'if [ $STATUS -ne 0 ]; then',
  '  echo "[pre-push] Gate failed. Push aborted."',
  '  exit 1',
  'fi',
  'exit 0',
  ''
].join('\n');

fs.mkdirSync(path.dirname(HOOK_PATH), { recursive: true });
fs.writeFileSync(HOOK_PATH, HOOK_SCRIPT, { encoding: 'utf8', mode: 0o755 });
console.log(`Installed local pre-push gate at: ${HOOK_PATH}`);
