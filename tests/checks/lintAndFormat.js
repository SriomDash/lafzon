'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

/**
 * Independent Static Quality Gate:
 *  1. Syntax validation (`node --check`)
 *  2. Lint rules ('use strict', no var, no eval/debugger, strict equality)
 *  3. Formatting rules (2-space indent, no tabs, no trailing spaces, final newline)
 *  4. Unused imports (`require(...)` bindings never referenced)
 *  5. Unused variables (`const` / `let` bindings never referenced)
 */
const ROOT = path.resolve(__dirname, '..', '..');
const TARGET_DIRS = ['lib', 'api', 'tests'];

function collectJsFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectJsFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      results.push(full);
    }
  }
  return results;
}

/**
 * Replaces comments and string/regex literals with spaces of identical length
 * so static identifier & operator checks never trigger false positives on text.
 */
function stripCommentsAndStrings(src) {
  let out = '';
  let i = 0;
  const n = src.length;

  while (i < n) {
    const ch = src[i];
    const next = src[i + 1];

    // Single-line comment
    if (ch === '/' && next === '/') {
      while (i < n && src[i] !== '\n') {
        out += ' ';
        i++;
      }
      continue;
    }

    // Multi-line comment
    if (ch === '/' && next === '*') {
      out += '  ';
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) {
        out += src[i] === '\n' ? '\n' : ' ';
        i++;
      }
      if (i < n) {
        out += '  ';
        i += 2;
      }
      continue;
    }

    // Single or double quoted string
    if (ch === '\'' || ch === '"') {
      const quote = ch;
      out += ' ';
      i++;
      while (i < n && src[i] !== quote) {
        if (src[i] === '\\' && i + 1 < n) {
          out += '  ';
          i += 2;
        } else {
          out += src[i] === '\n' ? '\n' : ' ';
          i++;
        }
      }
      if (i < n) {
        out += ' ';
        i++;
      }
      continue;
    }

    // Template literal (preserve ${...} expressions so variable usages inside them count!)
    if (ch === '`') {
      out += ' ';
      i++;
      while (i < n && src[i] !== '`') {
        if (src[i] === '\\' && i + 1 < n) {
          out += '  ';
          i += 2;
        } else if (src[i] === '$' && src[i + 1] === '{') {
          out += '  ';
          i += 2;
          let depth = 1;
          while (i < n && depth > 0) {
            if (src[i] === '{') depth++;
            else if (src[i] === '}') depth--;
            out += depth > 0 ? src[i] : ' ';
            i++;
          }
        } else {
          out += src[i] === '\n' ? '\n' : ' ';
          i++;
        }
      }
      if (i < n) {
        out += ' ';
        i++;
      }
      continue;
    }

    // Regex literal (heuristic: '/' after operator, keyword, '(' '[' '{' ',' ':' '=' '!' '?' ';' or start of line)
    if (ch === '/' && next !== '/' && next !== '*') {
      const prevNonSpace = out.trimEnd().slice(-1);
      if (!prevNonSpace || '(=[,:!&|?;{}\n'.includes(prevNonSpace)) {
        out += ' ';
        i++;
        let inClass = false;
        while (i < n && (src[i] !== '/' || inClass) && src[i] !== '\n') {
          if (src[i] === '\\' && i + 1 < n) {
            out += '  ';
            i += 2;
            continue;
          }
          if (src[i] === '[') inClass = true;
          else if (src[i] === ']') inClass = false;
          out += ' ';
          i++;
        }
        if (i < n && src[i] === '/') {
          out += ' ';
          i++;
          while (i < n && /[a-z]/i.test(src[i])) {
            out += ' ';
            i++;
          }
        }
        continue;
      }
    }

    out += ch;
    i++;
  }

  return out;
}

function countIdentifierOccurrences(codeWithoutLiterals, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Replace spread '...' with spaces so '...myVar' counts as a real usage while 'obj.myVar' does not
  const normalized = codeWithoutLiterals.replace(/\.\.\./g, '   ');
  const re = new RegExp(`(?<!\\.)\\b${escaped}\\b`, 'g');
  const matches = normalized.match(re);
  return matches ? matches.length : 0;
}

function extractBindingNames(bindingClause) {
  const trimmed = bindingClause.trim();
  const names = [];

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    const inner = trimmed.slice(1, -1);
    for (const part of inner.split(',')) {
      const cleaned = part.trim();
      if (!cleaned) continue;
      const withoutDefault = cleaned.split('=')[0].trim();
      const pieces = withoutDefault.split(':');
      const localName = (pieces.length > 1 ? pieces[1] : pieces[0]).trim().replace(/^\.\.\./, '');
      if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(localName)) {
        names.push(localName);
      }
    }
  } else if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    const inner = trimmed.slice(1, -1);
    for (const part of inner.split(',')) {
      const localName = part.split('=')[0].trim().replace(/^\.\.\./, '');
      if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(localName)) {
        names.push(localName);
      }
    }
  } else if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(trimmed)) {
    names.push(trimmed);
  }

  return names;
}

function checkFile(filePath) {
  const rel = path.relative(ROOT, filePath).replace(/\\/g, '/');
  const issues = [];
  const raw = fs.readFileSync(filePath, 'utf8');
  const lines = raw.split(/\r?\n/);

  // 1. Syntax check via node --check
  const syntaxRes = spawnSync(process.execPath, ['--check', filePath], { encoding: 'utf8' });
  if (syntaxRes.status !== 0) {
    issues.push(`SYNTAX: ${(syntaxRes.stderr || 'Syntax error').trim()}`);
    return { rel, issues };
  }

  // 2. Formatting checks
  if (!raw.endsWith('\n')) {
    issues.push('FORMAT: Missing trailing newline at end of file.');
  }

  lines.forEach((line, idx) => {
    const lineNum = idx + 1;
    if (line.includes('\t')) {
      issues.push(`FORMAT (L${lineNum}): Hard tab character found; use 2 spaces.`);
    }
    if (/[ \t]+$/.test(line)) {
      issues.push(`FORMAT (L${lineNum}): Trailing whitespace.`);
    }
    const leadingMatch = line.match(/^( +)/);
    if (leadingMatch && !line.trimStart().startsWith('*')) {
      if (leadingMatch[1].length % 2 !== 0) {
        issues.push(`FORMAT (L${lineNum}): Odd indentation (${leadingMatch[1].length} spaces); expected 2-space increments.`);
      }
    }
  });

  // 3. Lint rules on stripped code
  const stripped = stripCommentsAndStrings(raw);
  const strippedLines = stripped.split(/\r?\n/);

  if (!raw.trimStart().startsWith("'use strict';") && !raw.trimStart().startsWith('"use strict";')) {
    issues.push('LINT: Missing "use strict" directive at top of file.');
  }

  strippedLines.forEach((sLine, idx) => {
    const lineNum = idx + 1;
    if (/\bvar\s+/.test(sLine)) {
      issues.push(`LINT (L${lineNum}): Avoid "var"; use "const" or "let".`);
    }
    if (/\bdebugger\b/.test(sLine)) {
      issues.push(`LINT (L${lineNum}): Leftover "debugger" statement.`);
    }
    if (/\beval\s*\(/.test(sLine)) {
      issues.push(`LINT (L${lineNum}): Disallowed "eval()" call.`);
    }
    if (/[^=!<>]==[^=]/.test(sLine) || /[^!]!=[^=]/.test(sLine)) {
      issues.push(`LINT (L${lineNum}): Use strict equality (=== / !==).`);
    }
  });

  // 4. Unused imports (require bindings)
  const importRegex = /\b(?:const|let)\s+((?:\{[^}]+\}|\[[^\]]+\]|[A-Za-z_$][A-Za-z0-9_$]*))\s*=\s*require\s*\(/g;
  const importedNames = new Set();
  let m;
  while ((m = importRegex.exec(stripped)) !== null) {
    const names = extractBindingNames(m[1]);
    for (const name of names) {
      importedNames.add(name);
      if (name.startsWith('_')) continue;
      // Declaration itself counts as 1 occurrence; must appear >= 2 times to be used
      if (countIdentifierOccurrences(stripped, name) < 2) {
        issues.push(`UNUSED_IMPORT: "${name}" is imported via require() but never used.`);
      }
    }
  }

  // 5. Unused variables (const / let declarations outside require() and for-loops)
  const varRegex = /\b(?:const|let)\s+((?:\{[^}]+\}|\[[^\]]+\]|[A-Za-z_$][A-Za-z0-9_$]*))\s*=/g;
  while ((m = varRegex.exec(stripped)) !== null) {
    const afterEq = stripped.slice(m.index + m[0].length).trimStart();
    if (afterEq.startsWith('require(') || afterEq.startsWith('require (')) continue;

    const names = extractBindingNames(m[1]);
    for (const name of names) {
      if (name.startsWith('_') || importedNames.has(name)) continue;
      if (countIdentifierOccurrences(stripped, name) < 2) {
        issues.push(`UNUSED_VAR: "${name}" is declared but never used.`);
      }
    }
  }

  return { rel, issues };
}

function runQualityChecks() {
  const files = [];
  for (const dir of TARGET_DIRS) {
    files.push(...collectJsFiles(path.join(ROOT, dir)));
  }

  let totalIssues = 0;
  const report = [];

  for (const file of files) {
    const res = checkFile(file);
    report.push(res);
    totalIssues += res.issues.length;
  }

  return {
    passed: totalIssues === 0,
    filesChecked: files.length,
    totalIssues,
    report
  };
}

if (require.main === module) {
  const result = runQualityChecks();
  console.log(`[QUALITY] Checked ${result.filesChecked} JS files.`);
  for (const item of result.report) {
    if (item.issues.length > 0) {
      console.error(`  FAIL ${item.rel}`);
      for (const issue of item.issues) {
        console.error(`    - ${issue}`);
      }
    }
  }
  if (!result.passed) {
    console.error(`[QUALITY] Failed with ${result.totalIssues} issue(s).`);
    process.exit(1);
  }
  console.log('[QUALITY] Lint, formatting, unused imports, and unused variables: ALL PASSED.');
}

module.exports = {
  runQualityChecks
};
