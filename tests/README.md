# lafzon Independent Test & Quality Gate (`tests/`)

Self-contained, zero-extra-dependency quality & testing suite powered by Node 24's native test runner and V8 coverage.

## Quick Start for Contributors
1. **Run offline (no `.env` required)**:
   ```bash
   node tests/run-all.js --offline
   ```
   Runs Stage 1 (lint, formatting, unused imports & variables) + Stage 2 (unit tests + `> 70%` V8 coverage gate).
2. **Run full suite including live Supabase integration & latency tests**:
   Copy `.env.example` to `.env`, add your Supabase credentials, and run:
   ```bash
   node tests/run-all.js
   ```
3. **Auto-run after every edit (watch mode)**:
   ```bash
   node tests/run-all.js --watch
   ```
4. **Optional local Git pre-push gate**:
   ```bash
   node tests/install-hook.js
   ```
   Installs `.git/hooks/pre-push` locally so `git push` automatically runs `node tests/run-all.js` and blocks pushing if any check or the `> 70%` coverage gate fails.
