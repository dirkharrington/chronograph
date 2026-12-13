import { spawnSync } from 'node:child_process';
import { expect, test } from './fixtures';

const root = `${import.meta.dirname}/..`;

test('the reporter fails a run containing a spec that uses plain @playwright/test', ({
  csp,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'one nested run is enough');
  const run = spawnSync(
    'npx',
    ['playwright', 'test', '-c', 'tests/playwright-negative/playwright.config.ts'],
    { cwd: root, encoding: 'utf8', env: { ...process.env, CI: '' } },
  );
  const out = `${run.stdout}\n${run.stderr}`;
  expect(csp).toEqual([]);
  expect(run.status).not.toBe(0);
  expect(out).toContain('CSP guard missing: 2 test(s)');
  expect(out).toContain('one > plain-test.spec.ts > NEGATIVE-CONTROL unguarded plain test');
  expect(out).toContain('two > plain-test.spec.ts > NEGATIVE-CONTROL unguarded plain test');
  expect(out).not.toMatch(/- .*skipped/);
  expect(out).not.toMatch(/- .*POSITIVE-CONTROL/);
});
