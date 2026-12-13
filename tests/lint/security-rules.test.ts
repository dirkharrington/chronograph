/// <reference types="node" />
import { ESLint } from 'eslint';
import { beforeAll, vi } from 'vitest';

const eslint = new ESLint({ cwd: `${import.meta.dirname}/../..` });

/**
 * Cause of the flaky failures: the first lintText per file pays ESLint's one-off start-up (config load, then the
 * typed-lint TypeScript program, several seconds), and the default 5 s test timeout is too tight when other
 * suites share the CPU. The ESLint instance is already shared, so warm it once in beforeAll and give every test
 * in this file a generous timeout. The timeout is a hang guard, not a speed assertion.
 */
const FILE_TIMEOUT_MS = 60_000;
vi.setConfig({ testTimeout: FILE_TIMEOUT_MS, hookTimeout: FILE_TIMEOUT_MS });

beforeAll(async () => {
  await eslint.lintText('export const warm = 1;\n', { filePath: 'src/theme/theme.ts' });
});

async function ruleIds(code: string, filePath: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).map((m) => m.ruleId ?? 'fatal');
}

/** Messages from the syntax bans only; undeclared names in a snippet add unrelated noise. */
async function messages(code: string, filePath: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? [])
    .filter((m) => m.ruleId === 'no-restricted-syntax' || m.ruleId === null)
    .map((m) => m.message);
}

const SET_ATTR = /setAttribute with srcdoc or an on\* name/;
const SET_ATTR_NS = /setAttributeNS with srcdoc or an on\* name/;
const DOC_WRITE = /document\.write is not allowed/;
const DOC_WRITELN = /document\.writeln is not allowed/;
const JSX_SRCDOC = /JSX srcDoc/;

/** Snippets that need no JSX, so they lint the same in .ts, .tsx and .js. */
const f0cFlagged: readonly (readonly [code: string, message: RegExp])[] = [
  ["el['setAttribute']('onclick', x);", SET_ATTR],
  ["el[`setAttribute`]('srcdoc', x);", SET_ATTR],
  ['el.setAttribute(`on${e}`, x);', SET_ATTR],
  ["el['setAttribute'](`srcdoc`, x);", SET_ATTR],
  ["el.setAttributeNS(null, 'onload', x);", SET_ATTR_NS],
  ["el['setAttributeNS'](null, 'srcdoc', x);", SET_ATTR_NS],
  ["el[`setAttributeNS`](null, 'ONERROR', x);", SET_ATTR_NS],
  ['el.setAttributeNS(null, `on${e}`, x);', SET_ATTR_NS],
  ["document['write'](x);", DOC_WRITE],
  ['window.document.write(x);', DOC_WRITE],
  ["window.document['writeln'](x);", DOC_WRITELN],
  ['globalThis.document.write(x);', DOC_WRITE],
  ['self.document.writeln(x);', DOC_WRITELN],
  ["window['document'].write(x);", DOC_WRITE],
  ['document[`write`](x);', DOC_WRITE],
  ['document.writeln(x);', DOC_WRITELN],
];

const f0cClean: readonly string[] = [
  "el.setAttribute('class', x);",
  "el.setAttributeNS(null, 'class', x);",
  "el['setAttribute']('class', x);",
  "el.setAttributeNS('onx', 'class', x);",
  'stream.write(x);',
  "writer['write'](x);",
  'void res.document.title;',
  'window.document.title = x;',
  'res.document.print(x);',
];

const sinks: readonly (readonly [name: string, code: string, rule: string])[] = [
  ['innerHTML', 'el.innerHTML = x;', 'no-restricted-properties'],
  ['setHTMLUnsafe', 'el.setHTMLUnsafe(x);', 'no-restricted-properties'],
  ['parseHTMLUnsafe', 'Document.parseHTMLUnsafe(x);', 'no-restricted-properties'],
  ['setAttribute srcdoc', "el.setAttribute('srcdoc', x);", 'no-restricted-syntax'],
  ['setAttribute SRCDOC', "el.setAttribute('SRCDOC', x);", 'no-restricted-syntax'],
  ['setAttribute onclick', "el.setAttribute('onclick', x);", 'no-restricted-syntax'],
  ['setAttribute onerror', "el.setAttribute('onerror', x);", 'no-restricted-syntax'],
  ['document.write', 'document.write(x);', 'no-restricted-syntax'],
  ['eval', 'eval(x);', 'no-eval'],
];

describe('security lint rules', () => {
  describe.each(['src/theme/theme.ts', 'src/__probe__.js'])('in %s', (filePath) => {
    it.each(sinks)('reports %s', async (_name, code, rule) => {
      expect(await ruleIds(code, filePath)).toContain(rule);
    });

    it('reports nothing for a clean snippet', async () => {
      const code =
        "export const el = document.createElement('div');\nel.setAttribute('title', 'hi');\nel.textContent = 'ok';\n";
      expect(await ruleIds(code, filePath)).toEqual([]);
    });
  });

  describe.each(['src/theme/theme.ts', 'src/main.tsx', 'src/__probe__.js', 'src/__probe__.jsx'])(
    'F0c in %s',
    (filePath) => {
      it.each(f0cFlagged)('reports %s', async (code, message) => {
        expect((await messages(code, filePath)).some((m) => message.test(m))).toBe(true);
      });

      it.each(f0cClean)('reports nothing for %s', async (code) => {
        expect(await messages(code, filePath)).toEqual([]);
      });
    },
  );

  describe.each(['src/main.tsx', 'src/__probe__.jsx'])('JSX srcDoc in %s', (filePath) => {
    it.each(['<iframe srcDoc={x} />', '<iframe srcdoc="<b>" />', '<iframe SRCDOC={x} />'])(
      'reports %s',
      async (jsx) => {
        const code = `export const a = ${jsx};\n`;
        expect((await messages(code, filePath)).some((m) => JSX_SRCDOC.test(m))).toBe(true);
      },
    );

    it('reports nothing for a clean iframe', async () => {
      const code = 'export const a = <iframe title="t" src="/a" />;\n';
      expect((await messages(code, filePath)).some((m) => JSX_SRCDOC.test(m))).toBe(false);
    });
  });

  it.each(['src/theme/theme.ts', 'src/__probe__.js', 'src/__probe__.jsx', 'vite.config.ts'])(
    'bans importing ajv and ajv subpaths from production file %s',
    async (filePath) => {
      for (const spec of ['ajv', 'ajv/dist/2020', 'ajv/dist/jtd']) {
        const code = `import A from '${spec}';\nvoid A;\n`;
        expect(await ruleIds(code, filePath)).toContain('no-restricted-imports');
      }
    },
  );

  it.each(['tests/assets/x.test.ts', 'src/theme/a.test.ts', 'src/test/helper.ts', 'e2e/x.ts'])(
    'allows importing ajv in test-only file %s',
    async (filePath) => {
      const code = "import A from 'ajv';\nvoid A;\n";
      expect(await ruleIds(code, filePath)).not.toContain('no-restricted-imports');
    },
  );

  it('reports dangerouslySetInnerHTML in .jsx', async () => {
    const code = 'export const A = ({ h }) => <div dangerouslySetInnerHTML={{ __html: h }} />;\n';
    expect(await ruleIds(code, 'src/__probe__.jsx')).toContain('react/no-danger');
  });

  it.each(['src/theme/theme.ts', 'src/__probe__.js', 'src/__probe__.jsx'])(
    'bans importing src/test from non-test code in %s',
    async (filePath) => {
      const code = "import { x } from './test/setup';\nvoid x;\n";
      expect(await ruleIds(code, filePath)).toContain('no-restricted-imports');
    },
  );

  const testPackages = [
    'axe-core',
    'axe-core/locales/de.json',
    '@axe-core/playwright',
    'vitest',
    'vitest/config',
    '@vitest/coverage-v8',
    '@testing-library/react',
    '@testing-library/user-event',
    'jsdom',
    '@playwright/test',
    'playwright',
  ];

  /** One statement per package, so one lint pass per file checks every package. */
  const importAll = (form: 'import' | 'reexport' | 'type'): string =>
    testPackages
      .map((spec, i) =>
        form === 'import'
          ? `import P${i} from '${spec}';\nvoid P${i};\n`
          : form === 'type'
            ? `import type * as T${i} from '${spec}';\nexport type X${i} = T${i}.default;\n`
            : `export * from '${spec}';\n`,
      )
      .join('');

  /** Distinct lines flagged: one import can match several patterns (e.g. **\/test) and report twice. */
  const bannedLines = async (code: string, filePath: string): Promise<number> => {
    const [result] = await eslint.lintText(code, { filePath });
    const lines = (result?.messages ?? [])
      .filter((m) => m.ruleId === 'no-restricted-imports')
      .map((m) => m.line);
    return new Set(lines).size;
  };

  it.each(['src/theme/theme.ts', 'src/main.tsx', 'src/__probe__.js', 'src/__probe__.jsx'])(
    'bans every test-only package, by import and re-export, in production file %s',
    async (filePath) => {
      expect(await bannedLines(importAll('import'), filePath)).toBe(testPackages.length);
      expect(await bannedLines(importAll('reexport'), filePath)).toBe(testPackages.length);
    },
  );

  it('bans a type-only vitest import in production code', async () => {
    const code = "import type { Mock } from 'vitest';\nexport type M = Mock;\n";
    expect(await ruleIds(code, 'src/theme/theme.ts')).toContain('no-restricted-imports');
    expect(await bannedLines(importAll('type'), 'src/theme/theme.ts')).toBe(testPackages.length);
  });

  it.each(['src/theme/a.test.ts', 'src/theme/a.test.js', 'src/test/helper.ts', 'tests/x.test.ts'])(
    'allows test-only packages in test file %s',
    async (filePath) => {
      expect(await bannedLines(importAll('import'), filePath)).toBe(0);
    },
  );

  it('allows the src/test import in a .js test file', async () => {
    const code = "import { x } from './test/setup';\nvoid x;\n";
    expect(await ruleIds(code, 'src/theme/a.test.js')).not.toContain('no-restricted-imports');
  });
});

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
