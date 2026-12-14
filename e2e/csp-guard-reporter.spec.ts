import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from './fixtures';

const root = `${import.meta.dirname}/..`;

test('the csp-guard reporter is registered in every project', ({ csp }, testInfo) => {
  // `--reporter=list` or a config edit would drop the reporter and with it the whole runtime check.
  const reporters = testInfo.config.reporter as unknown as readonly (readonly [string, unknown])[];
  expect(
    reporters.some(([path]) => /[\\/]e2e[\\/]reporters[\\/]csp-guard-reporter\.ts$/.test(path)),
    'the csp-guard reporter is registered',
  ).toBe(true);
  expect(csp).toEqual([]);
});

test('the reporter fails a run containing a spec that uses plain @playwright/test', ({
  csp,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'desktop',
    'one nested run is enough, and it runs Chromium only',
  );
  const outputDir = mkdtempSync(join(tmpdir(), 'chronograph-negative-control-'));
  try {
    const run = spawnSync(
      'npx',
      [
        '--no-install',
        'playwright',
        'test',
        '-c',
        'tests/playwright-negative/playwright.config.ts',
      ],
      {
        cwd: root,
        encoding: 'utf8',
        env: { ...process.env, CI: '', NEGATIVE_CONTROL_OUTPUT: outputDir },
      },
    );
    const out = `${run.stdout}\n${run.stderr}`;
    expect(csp).toEqual([]);
    expect(run.status).not.toBe(0);
    expect(out).toContain('CSP guard missing: 2 test(s)');
    expect(out).toContain('one > plain-test.spec.ts > NEGATIVE-CONTROL unguarded plain test');
    expect(out).toContain('two > plain-test.spec.ts > NEGATIVE-CONTROL unguarded plain test');
    expect(out).not.toMatch(/- .*skipped/);
    expect(out).not.toMatch(/- .*POSITIVE-CONTROL/);
  } finally {
    rmSync(outputDir, { recursive: true, force: true });
  }
});
