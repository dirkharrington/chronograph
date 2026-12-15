// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { eslint, setupEslintHarness } from './support/eslint-harness';

setupEslintHarness();

describe('e2e specs cannot forge or bypass the CSP guard', () => {
  const SPEC = 'e2e/shell.spec.ts';
  const bans = async (code: string, filePath: string): Promise<string[]> => {
    const [result] = await eslint.lintText(code, { filePath });
    return (result?.messages ?? [])
      .filter((m) => m.ruleId === 'no-restricted-syntax')
      .map((m) => m.message);
  };

  it.each([
    "const a = { type: 'csp-guard', description: 'active' };\nvoid a;\n",
    'const a = `csp-guard`;\nvoid a;\n',
    'const a = { type: "csp-guard" };\nvoid a;\n',
  ])('reports the annotation name in a spec: %s', async (code) => {
    expect(await bans(code, SPEC)).toEqual([expect.stringMatching(/csp-guard/)]);
  });
  it('allows the annotation name in fixtures.ts and the reporter only', async () => {
    const code = "const a = 'csp-guard';\nvoid a;\n";
    expect(await bans(code, 'e2e/fixtures.ts')).toEqual([]);
    expect(await bans(code, 'e2e/reporters/csp-guard-reporter.ts')).toEqual([]);
  });
  it.each([
    'base.extend({ csp: [], });',
    "base.extend({ 'csp': [] });",
    'base.extend({ [`csp`]: [] });',
    'base.extend({ csp });',
    'fn.use({ csp: [] });',
  ])('reports a csp key in extend/use: %s', async (code) => {
    expect(await bans(`${code}\n`, SPEC)).toContainEqual(expect.stringMatching(/csp fixture/));
  });
  it('allows the csp fixture to be read and other keys to be set', async () => {
    expect(
      await bans('const { csp } = fixtures;\nfn.use({ other: 1 });\nvoid csp;\n', SPEC),
    ).toEqual([]);
  });
  it('allows the csp key in fixtures.ts', async () => {
    expect(await bans('base.extend({ csp: [] });\n', 'e2e/fixtures.ts')).toEqual([]);
  });
  it.each([
    'browser.newContext();',
    'browser.newPage();',
    "browser['newContext']();",
    'pw.browser.newPage();',
  ])('reports a second context from the browser: %s', async (code) => {
    expect(await bans(`${code}\n`, SPEC)).toEqual([expect.stringMatching(/without the CSP guard/)]);
  });
  it('allows a page opened from the guarded context, and fixtures.ts', async () => {
    expect(await bans('page.context().newPage();\n', SPEC)).toEqual([]);
    expect(await bans('browser.newContext();\n', 'e2e/fixtures.ts')).toEqual([]);
  });
});
