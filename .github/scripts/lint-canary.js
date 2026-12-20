// Lint canary (D1). Proves the security-relevant ESLint rules still fire.
//
// eslint-plugin-react and eslint-plugin-jsx-a11y are forced onto ESLint 10 through package.json
// "overrides". If a plugin silently stops loading or a rule is dropped from eslint.config.js,
// `npm run lint` would still pass. This script seeds a file that must trip each rule below, runs
// ESLint on it and fails unless every expected rule reports an error. The seeded file is always
// removed afterwards.
//
// Run from the repository root: node .github/scripts/lint-canary.js
// Uses process.stdout/stderr rather than console so the script itself passes `no-console`.

import { spawnSync } from 'node:child_process';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = (line) => process.stdout.write(`${line}\n`);
const err = (line) => process.stderr.write(`${line}\n`);

// Rule id -> threat model reference (docs/architecture/chronograph.md section 8).
const EXPECTED = {
  'react/no-danger': 'T1 (XSS), eslint-plugin-react under the ESLint 10 override',
  'jsx-a11y/alt-text': 'eslint-plugin-jsx-a11y under the ESLint 10 override',
  'no-console': 'T7 (debug info in the bundle)',
};

// Inside src/ so the typed-lint project service and the TSX rules apply to it.
const canaryPath = join('src', '__lint_canary__.tsx');

const canarySource = `export function LintCanary({ html }: { html: string }) {
  console.log(html);
  return (
    <div>
      <div dangerouslySetInnerHTML={{ __html: html }} />
      <img src="canary.png" />
    </div>
  );
}
`;

if (existsSync(canaryPath)) {
  err(`lint-canary: ${canaryPath} already exists; refusing to overwrite it.`);
  process.exit(1);
}

let result;
try {
  writeFileSync(canaryPath, canarySource, { flag: 'wx' });
  result = spawnSync(
    process.execPath,
    [join('node_modules', 'eslint', 'bin', 'eslint.js'), '--format', 'json', canaryPath],
    { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
  );
} finally {
  rmSync(canaryPath, { force: true });
}

if (result.error) {
  err(`lint-canary: could not run ESLint: ${result.error.message}`);
  process.exit(1);
}

// ESLint exits 1 when it reports lint errors, 2 on a config or runtime failure.
if (result.status !== 1) {
  err(`lint-canary: expected ESLint to exit 1 on the seeded file, got ${result.status}.`);
  if (result.stderr) err(result.stderr);
  process.exit(1);
}

let reports;
try {
  reports = JSON.parse(result.stdout);
} catch {
  err('lint-canary: ESLint did not return JSON output.');
  err(result.stdout.slice(0, 2000));
  process.exit(1);
}

// Errors only: `npm run lint` passes with warnings, so a rule downgraded to a warning counts as missing.
const firing = new Set(
  reports.flatMap((file) => file.messages.filter((m) => m.severity === 2).map((m) => m.ruleId)),
);

const missing = Object.keys(EXPECTED).filter((rule) => !firing.has(rule));
for (const rule of Object.keys(EXPECTED)) {
  out(`${firing.has(rule) ? 'ok     ' : 'MISSING'} ${rule}  (${EXPECTED[rule]})`);
}

if (missing.length > 0) {
  err(
    `lint-canary: ${missing.length} expected rule(s) did not report an error: ${missing.join(', ')}. ` +
      'Restore the rule in eslint.config.js or fix the plugin override before merging.',
  );
  process.exit(1);
}

out('lint-canary: all expected security and a11y rules fire.');
