// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { eslint, ruleIds, setupEslintHarness } from './support/eslint-harness';

setupEslintHarness();

describe('.mjs scripts under .github/scripts (D2)', () => {
  it('are linted, not ignored, and have type-aware checks off', async () => {
    const filePath = '.github/scripts/check-dist.mjs';
    expect(await eslint.isPathIgnored(filePath)).toBe(false);
    // A typed rule must not run (the type-aware parser would reject a file outside the TS project).
    const [result] = await eslint.lintText('const x = 1;\nexport default x;\n', { filePath });
    expect(result?.messages.filter((m) => m.fatal)).toEqual([]);
    // Still linted: a plain rule fires.
    expect(await ruleIds('missingName();\n', filePath)).toContain('no-undef');
    expect(await ruleIds('eval("1");\n', '.github/scripts/x.mjs')).toContain('no-eval');
    const config = (await eslint.calculateConfigForFile(filePath)) as unknown as {
      rules: Record<string, unknown[]>;
      languageOptions: { globals: Record<string, unknown> };
    };
    expect(config.rules['@typescript-eslint/no-floating-promises']?.[0]).toBe(0);
    expect(config.languageOptions.globals).toHaveProperty('process');
  });
});

describe('no-eval covers every source extension', () => {
  const EXTS = ['js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx', 'mts', 'cts'] as const;
  // Type-aware files must exist in the TS project to be parsed, so a virtual src/x.ts reports a fatal parse
  // error. The resolved config is checked for those; the plain-JS family is also linted for real.
  it.each(EXTS)('applies no-eval as an error to src/x.%s', async (ext) => {
    const config = (await eslint.calculateConfigForFile(`src/x.${ext}`)) as unknown as {
      rules: Record<string, unknown[]>;
    };
    expect(config.rules['no-eval']?.[0]).toBe(2);
  });
  it.each(['js', 'jsx', 'mjs', 'cjs'])('reports eval in src/x.%s', async (ext) => {
    expect(await ruleIds('eval("1");\n', `src/x.${ext}`)).toContain('no-eval');
  });
});
