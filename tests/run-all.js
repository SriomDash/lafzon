'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { runQualityChecks } = require('./checks/lintAndFormat');

/**
 * Single Master Quality & Test Pipeline for lafzon.
 * Runs sequentially:
 *   1. Lint, formatting, unused-imports & unused-variables check
 *   2. Independent Unit Tests (lib + API routes — runs 100% offline without .env)
 *   3. Live Integration, Response Contract & Latency Tests (auto-runs when .env is configured)
 *   4. V8 Coverage Gate (> 70% line coverage required to print coverage & pass gate)
 *
 * Usage:
 *   node tests/run-all.js            -> Full gate (live integration if .env exists, offline otherwise)
 *   node tests/run-all.js --offline  -> Force offline mode (lint + unit + >70% coverage)
 *   node tests/run-all.js --watch    -> Auto-run after every change in lib/, api/, or tests/
 */
const ROOT = path.resolve(__dirname, '..');
const COVERAGE_THRESHOLD = 70;

function hasSupabaseCredentials() {
  if (fs.existsSync(path.join(ROOT, '.env'))) return true;
  return Boolean(
    process.env.SUPABASE_PROJECT_URL &&
    process.env.SUPABASE_PUBLISHABLE_API_KEY
  );
}

function collectTestFiles(relDir) {
  const fullDir = path.join(ROOT, relDir);
  if (!fs.existsSync(fullDir)) return [];
  return fs
    .readdirSync(fullDir)
    .filter((f) => f.endsWith('.test.js'))
    .sort()
    .map((f) => path.join(fullDir, f));
}

function runNodeTests(files, withCoverage = false, extraEnv = {}) {
  const args = ['--dns-result-order=ipv4first', '--test', '--test-concurrency=1', '--test-reporter=spec'];
  if (withCoverage) {
    args.push(
      '--experimental-test-coverage',
      '--test-coverage-include=lib/**/*.js',
      '--test-coverage-include=api/**/*.js'
    );
  }
  args.push(...files);

  const res = spawnSync(process.execPath, args, {
    cwd: ROOT,
    encoding: 'utf8',
    env: { ...process.env, ...extraEnv }
  });

  return {
    passed: res.status === 0,
    stdout: res.stdout || '',
    stderr: res.stderr || ''
  };
}

/**
 * Extracts Node's native V8 coverage table and overall line/branch/function % from output.
 */
function parseCoverageSection(output) {
  const lines = output.split(/\r?\n/);
  const startIdx = lines.findIndex((l) => l.includes('start of coverage report'));
  const endIdx = lines.findIndex((l) => l.includes('end of coverage report'));

  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
    return { found: false, linePct: 0, branchPct: 0, funcPct: 0, tableText: '', withoutTable: output };
  }

  const tableLines = lines.slice(startIdx, endIdx + 1);
  const withoutTable = [...lines.slice(0, startIdx), ...lines.slice(endIdx + 1)].join('\n').trim();

  const allFilesLine = tableLines.find((l) => /all files\s*\|/i.test(l)) || '';
  const match = allFilesLine.match(/all files\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)/i);

  return {
    found: Boolean(match),
    linePct: match ? Number.parseFloat(match[1]) : 0,
    branchPct: match ? Number.parseFloat(match[2]) : 0,
    funcPct: match ? Number.parseFloat(match[3]) : 0,
    tableText: tableLines.join('\n'),
    withoutTable
  };
}

function runPipeline(options = {}) {
  const forceOffline = Boolean(options.offline);
  const canRunLive = !forceOffline && hasSupabaseCredentials();

  console.log('==================================================================');
  console.log(`  LAFZON INDEPENDENT QUALITY & TEST GATE (${canRunLive ? 'FULL LIVE' : 'OFFLINE'})`);
  console.log('==================================================================');

  // Stage 1: Lint, Formatting, Unused Imports & Unused Variables
  console.log('\n[STAGE 1/3] Running lint, formatting, unused imports & vars check...');
  const quality = runQualityChecks();
  if (!quality.passed) {
    for (const item of quality.report) {
      if (item.issues.length > 0) {
        console.error(`  FAIL ${item.rel}`);
        for (const issue of item.issues) {
          console.error(`    - ${issue}`);
        }
      }
    }
    console.error(`\n[BLOCKED] Stage 1 failed with ${quality.totalIssues} static issue(s). Fix before pushing.`);
    return false;
  }
  console.log(`  PASS: ${quality.filesChecked} JS files passed syntax, lint, format, and unused checks.`);

  // Stage 2: Independent Unit Tests
  console.log('\n[STAGE 2/3] Running independent unit tests...');
  const unitFiles = collectTestFiles(path.join('tests', 'unit'));
  const unitRes = runNodeTests(unitFiles, !canRunLive);

  if (!canRunLive) {
    const offlineCov = parseCoverageSection(unitRes.stdout);
    console.log(offlineCov.withoutTable);
    if (unitRes.stderr) process.stderr.write(unitRes.stderr);

    if (!unitRes.passed) {
      console.error('\n[BLOCKED] Stage 2 unit tests failed. Coverage suppressed. Push blocked.');
      return false;
    }

    console.log('\n[STAGE 3/3] Skipped live Supabase integration tests (no .env configured).');
    console.log('  Tip: Copy .env.example to .env to also run live integration & latency tests.');

    if (!offlineCov.found || offlineCov.linePct <= COVERAGE_THRESHOLD) {
      console.error(
        `\n[BLOCKED] Offline coverage gate failed: ${offlineCov.linePct.toFixed(2)}% (must be strictly > ${COVERAGE_THRESHOLD}%).`
      );
      return false;
    }

    console.log('\n==================================================================');
    console.log(`  OFFLINE CODE COVERAGE REPORT (Threshold > ${COVERAGE_THRESHOLD}% PASSED)`);
    console.log('==================================================================');
    console.log(offlineCov.tableText);
    console.log('------------------------------------------------------------------');
    console.log(
      `  Summary -> Lines: ${offlineCov.linePct.toFixed(2)}% | Branches: ${offlineCov.branchPct.toFixed(2)}% | Functions: ${offlineCov.funcPct.toFixed(2)}%`
    );
    console.log('  GATE STATUS: OFFLINE CHECKS PASSED — SAFE TO PUSH');
    console.log('==================================================================');
    return true;
  }

  process.stdout.write(unitRes.stdout);
  if (unitRes.stderr) process.stderr.write(unitRes.stderr);
  if (!unitRes.passed) {
    console.error('\n[BLOCKED] Stage 2 unit tests failed. Push blocked.');
    return false;
  }
  console.log('  PASS: All independent unit tests succeeded.');

  // Stage 3: Full Suite (Unit + Live Integration + Latency) with V8 Code Coverage Gate
  console.log('\n[STAGE 3/3] Running live integration, response & latency tests + V8 coverage...');
  const integrationFiles = collectTestFiles(path.join('tests', 'integration'));
  const allSuiteRes = runNodeTests([...unitFiles, ...integrationFiles], true);
  const cov = parseCoverageSection(allSuiteRes.stdout);

  console.log(cov.withoutTable);
  if (allSuiteRes.stderr) process.stderr.write(allSuiteRes.stderr);

  if (!allSuiteRes.passed) {
    console.error('\n[BLOCKED] Stage 3 integration/latency tests failed. Coverage suppressed. Push blocked.');
    return false;
  }

  if (!cov.found || cov.linePct <= COVERAGE_THRESHOLD) {
    console.error(
      `\n[BLOCKED] Coverage gate failed: line coverage is ${cov.linePct.toFixed(2)}% (must be strictly > ${COVERAGE_THRESHOLD}%).`
    );
    return false;
  }

  console.log('\n==================================================================');
  console.log(`  CODE COVERAGE REPORT (Threshold > ${COVERAGE_THRESHOLD}% PASSED)`);
  console.log('==================================================================');
  console.log(cov.tableText);
  console.log('------------------------------------------------------------------');
  console.log(
    `  Summary -> Lines: ${cov.linePct.toFixed(2)}% | Branches: ${cov.branchPct.toFixed(2)}% | Functions: ${cov.funcPct.toFixed(2)}%`
  );
  console.log('  GATE STATUS: ALL CHECKS PASSED — SAFE TO PUSH');
  console.log('==================================================================');
  return true;
}

function startWatchMode(options) {
  const watchDirs = ['lib', 'api', 'tests'].map((d) => path.join(ROOT, d));
  let timer = null;
  let running = false;

  function trigger(reason) {
    if (running) return;
    running = true;
    console.log(`\n[WATCH] Change detected (${reason}). Re-running full gate...`);
    runPipeline(options);
    running = false;
  }

  trigger('initial run');

  for (const dir of watchDirs) {
    if (!fs.existsSync(dir)) continue;
    fs.watch(dir, { recursive: true }, (_event, filename) => {
      if (!filename || !filename.endsWith('.js')) return;
      clearTimeout(timer);
      timer = setTimeout(() => trigger(filename), 400);
    });
  }

  console.log('\n[WATCH] Watching lib/, api/, and tests/ for changes... Press Ctrl+C to stop.');
}

if (require.main === module) {
  const isWatch = process.argv.includes('--watch');
  const isOffline = process.argv.includes('--offline');
  if (isWatch) {
    startWatchMode({ offline: isOffline });
  } else {
    const ok = runPipeline({ offline: isOffline });
    process.exit(ok ? 0 : 1);
  }
}

module.exports = {
  runPipeline
};
