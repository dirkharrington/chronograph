// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { eslint, SET_ATTR, setupEslintHarness } from './support/eslint-harness';

setupEslintHarness();

describe('e2e specs import the guarded test from ./fixtures (F21)', () => {
  // A virtual spec path is not in the TS project, so type-aware parsing would fail: the resolved config is checked
  // for e2e/x.spec.ts, and the code is linted under real files (an existing spec, and e2e/fixtures.ts).
  const SPEC = 'e2e/shell.spec.ts';
  const restricted = async (code: string, filePath: string): Promise<string[]> => {
    const [result] = await eslint.lintText(code, { filePath });
    return (result?.messages ?? [])
      .filter((m) => m.ruleId === 'no-restricted-imports')
      .map((m) => m.message);
  };

  it('applies the import ban to every e2e .ts file but fixtures.ts', async () => {
    const rule = async (file: string) =>
      (
        (await eslint.calculateConfigForFile(file)) as unknown as {
          rules: Record<string, unknown[]>;
        }
      ).rules['no-restricted-imports'];
    expect(JSON.stringify(await rule('e2e/x.spec.ts'))).toContain('@playwright/test');
    expect(JSON.stringify(await rule('e2e/helper.ts'))).toContain('@playwright/test');
    expect(JSON.stringify(await rule('e2e/lib/deep/helper.ts'))).toContain('@playwright/test');
    expect(await rule('e2e/fixtures.ts')).toBeUndefined();
  });
  it('applies the syntax bans to a non-spec helper and not to fixtures.ts', async () => {
    const selectors = async (file: string) =>
      JSON.stringify(
        (
          (await eslint.calculateConfigForFile(file)) as unknown as {
            rules: Record<string, unknown[]>;
          }
        ).rules['no-restricted-syntax'],
      );
    expect(await selectors('e2e/helper.ts')).toContain('ImportExpression');
    expect(await selectors('e2e/fixtures.ts')).not.toContain('ImportExpression');
  });
  it('reports a re-export of test from a helper-style statement', async () => {
    expect(await restricted("export { test } from '@playwright/test';\n", SPEC)).toHaveLength(1);
    expect(
      await restricted("export { default as test } from 'playwright/test';\n", SPEC),
    ).toHaveLength(1);
    expect(await restricted("export * from '@playwright/test';\n", SPEC)).toHaveLength(1);
  });
  it('reports playwright/lib paths', async () => {
    for (const spec of ['playwright/lib/index', 'playwright/lib/common/testType']) {
      expect(await restricted(`import * as t from '${spec}';\nvoid t;\n`, SPEC)).toHaveLength(1);
      expect(await restricted(`export * from '${spec}';\n`, SPEC)).toHaveLength(1);
    }
  });
  const syntaxBans = async (code: string, filePath: string): Promise<string[]> => {
    const [result] = await eslint.lintText(code, { filePath });
    return (result?.messages ?? [])
      .filter((m) => m.ruleId === 'no-restricted-syntax')
      .map((m) => m.message);
  };
  it.each([
    "const m = await import('@playwright/test');\nvoid m;\n",
    "const m = await import('playwright/test');\nvoid m;\n",
    "const m = await import('playwright/lib/index');\nvoid m;\n",
    'const m = await import(`@playwright/test`);\nvoid m;\n',
    "const m = await import('playwright');\nvoid m;\n",
  ])('reports dynamic import: %s', async (code) => {
    expect(await syntaxBans(code, SPEC)).toEqual([expect.stringMatching(/Dynamic import/)]);
  });
  it.each([
    "import { createRequire } from 'node:module';\nvoid createRequire(import.meta.url)('@playwright/test');\n",
    "import { createRequire } from 'node:module';\nvoid createRequire(import.meta.url)(`playwright/test`);\n",
    "declare const require: (id: string) => unknown;\nvoid require('@playwright/test');\n",
  ])('reports require: %s', async (code) => {
    expect(await syntaxBans(code, SPEC)).toEqual([expect.stringMatching(/require of Playwright/)]);
  });
  it.each([
    "const m = await import('./fixtures');\nvoid m;\n",
    "const m = await import('playwright-extra');\nvoid m;\n",
    "const m = await import('@playwright/testing');\nvoid m;\n",
    "import { createRequire } from 'node:module';\nvoid createRequire(import.meta.url)('node:fs');\n",
  ])('allows an unrelated dynamic import or require: %s', async (code) => {
    expect(await syntaxBans(code, SPEC)).toEqual([]);
  });
  it('still applies the earlier syntax bans in e2e', async () => {
    expect(await syntaxBans("el.setAttribute('onclick', x);\n", SPEC)).toEqual([
      expect.stringMatching(SET_ATTR),
    ]);
  });
  it.each([
    "import { createRequire } from 'node:module';\nvoid createRequire;\n",
    "import { createRequire as cr } from 'module';\nvoid cr;\n",
    "import * as m from 'node:module';\nvoid m;\n",
    "import m from 'node:module';\nvoid m;\n",
    "export { createRequire } from 'node:module';\n",
  ])('bans importing createRequire: %s', async (code) => {
    expect(await restricted(code, SPEC)).toHaveLength(1);
  });
  it.each([
    "import * as m from 'node:module';\nvoid m.createRequire;\n",
    "const m = process.getBuiltinModule('module');\nvoid m;\n",
    "const m = process['getBuiltinModule']('module');\nvoid m;\n",
    'const { createRequire } = { createRequire: 1 };\nvoid createRequire;\n',
  ])('bans the require factory names: %s', async (code) => {
    expect(
      (await syntaxBans(code, SPEC)).some((m) => /createRequire and getBuiltinModule/.test(m)),
    ).toBe(true);
  });
  it('applies the e2e bans to every source extension but not fixtures.ts', async () => {
    for (const ext of ['ts', 'tsx', 'mts', 'cts', 'js', 'mjs', 'cjs']) {
      const config = (await eslint.calculateConfigForFile(`e2e/helper.${ext}`)) as unknown as {
        rules: Record<string, unknown[]>;
      };
      expect(JSON.stringify(config.rules['no-restricted-imports'])).toContain('@playwright/test');
      expect(JSON.stringify(config.rules['no-restricted-syntax'])).toContain('ImportExpression');
    }
  });
  it('allows fixtures.ts to import dynamically', async () => {
    expect(
      await syntaxBans("const m = await import('@playwright/test');\nvoid m;\n", 'e2e/fixtures.ts'),
    ).toEqual([]);
  });
  it('reports test and an aliased test from @playwright/test', async () => {
    const plain = await restricted("import { test } from '@playwright/test';\nvoid test;\n", SPEC);
    expect(plain).toHaveLength(1);
    expect(plain[0]).toMatch(/Import test from '\.\/fixtures'/);
    expect(
      await restricted("import { test as base } from '@playwright/test';\nvoid base;\n", SPEC),
    ).toHaveLength(1);
  });
  it('reports the default import and the playwright/test subpath', async () => {
    expect(
      await restricted("import test from '@playwright/test';\nvoid test;\n", SPEC),
    ).toHaveLength(1);
    expect(
      await restricted("import { test } from 'playwright/test';\nvoid test;\n", SPEC),
    ).toHaveLength(1);
    expect(
      await restricted("import test from 'playwright/test';\nvoid test;\n", SPEC),
    ).toHaveLength(1);
    expect(
      await restricted("import * as pw from '@playwright/test';\nvoid pw;\n", SPEC),
    ).toHaveLength(1);
  });
  it('allows ./fixtures, type-only and expect imports', async () => {
    expect(await restricted("import { test } from './fixtures';\nvoid test;\n", SPEC)).toEqual([]);
    expect(
      await restricted(
        "import type { Page } from '@playwright/test';\nexport type P = Page;\n",
        SPEC,
      ),
    ).toEqual([]);
    expect(
      await restricted("import { expect } from '@playwright/test';\nvoid expect;\n", SPEC),
    ).toEqual([]);
  });
  it('allows fixtures.ts itself to import test', async () => {
    expect(
      await restricted(
        "import { test as base } from '@playwright/test';\nvoid base;\n",
        'e2e/fixtures.ts',
      ),
    ).toEqual([]);
  });
});
