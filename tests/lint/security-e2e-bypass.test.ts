// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { eslint, setupEslintHarness } from './support/eslint-harness';

setupEslintHarness();

describe('e2e specs cannot reach for broad guard-bypass routes', () => {
  const SPEC = 'e2e/shell.spec.ts';
  const bans = async (code: string, filePath: string, ruleId = 'no-restricted-syntax') => {
    const [result] = await eslint.lintText(code, { filePath });
    return (result?.messages ?? []).filter((m) => m.ruleId === ruleId).map((m) => m.message);
  };

  it.each([
    'base.extend({});',
    "base['extend']({});",
    'base[`extend`]({});',
    'const e = base.extend;\nvoid e;',
  ])('reports .extend: %s', async (code) => {
    expect(await bans(`${code}\n`, SPEC)).toEqual([expect.stringMatching(/\.extend/)]);
  });
  it.each([
    'async ({ browser }) => { void browser; };',
    'async ({ browserType }) => { void browserType; };',
    'async ({ playwright }) => { void playwright; };',
    "async ({ 'browser': b }) => { void b; };",
    'const { chromium } = pw;\nvoid chromium;',
  ])('reports taking the browser fixtures: %s', async (code) => {
    expect(await bans(`${code}\n`, SPEC)).toEqual([expect.stringMatching(/fixtures/)]);
  });
  it.each(['page.context().browser();', "page.context()['browser']();"])(
    'reports .browser(): %s',
    async (code) => {
      expect(await bans(`${code}\n`, SPEC)).toEqual([expect.stringMatching(/\.browser\(\)/)]);
    },
  );
  it.each(['pw.chromium.launch();', "pw['firefox'].launch();", 'pw.webkit;'])(
    'reports launching a browser: %s',
    async (code) => {
      expect(await bans(`${code}\n`, SPEC)).toEqual([expect.stringMatching(/launch a browser/)]);
    },
  );
  it('allows ordinary destructured fixtures and member access', async () => {
    expect(await bans('async ({ page, csp }) => { void page; void csp; };\n', SPEC)).toEqual([]);
  });
    // e2e/fixtures.ts builds the guarded `test` from Playwright's, so eslint.config.js exempts it.
  it('allows fixtures.ts to use all of them', async () => {
    const code =
      'base.extend({});\nasync ({ browser }) => { void browser; };\npw.chromium;\nx.browser();\n';
    expect(await bans(code, 'e2e/fixtures.ts')).toEqual([]);
  });
  it.each([
    "import 'playwright';",
    "import 'playwright-core';",
    "import type { X } from 'playwright';",
  ])('reports importing Playwright directly: %s', async (code) => {
    expect(await bans(`${code}\n`, SPEC, 'no-restricted-imports')).toHaveLength(1);
  });
  it.each([
    "import { x } from './reporters/csp-guard-reporter';",
    "import { x } from '../e2e/reporters/csp-guard-reporter.ts';",
    "import { x } from './reporters';",
  ])('reports importing a reporter: %s', async (code) => {
    expect(await bans(`${code}\nvoid x;\n`, SPEC, 'no-restricted-imports')).toEqual([
      expect.stringMatching(/Only e2e\/fixtures\.ts may import a reporter/),
    ]);
  });
  it('allows fixtures.ts to import a reporter and playwright', async () => {
    expect(
      await bans(
        "import { x } from './reporters/r';\nvoid x;\n",
        'e2e/fixtures.ts',
        'no-restricted-imports',
      ),
    ).toEqual([]);
  });
});
