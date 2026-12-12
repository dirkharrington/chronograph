/// <reference types="node" />
import { ESLint } from 'eslint';
import { beforeAll, describe, expect, it, vi } from 'vitest';

const eslint = new ESLint({ cwd: `${import.meta.dirname}/../..` });

// The first lintText pays ESLint's one-off start-up; see security-rules.test.ts. A hang guard, not a speed check.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

beforeAll(async () => {
  await eslint.lintText('export const warm = 1;\n', { filePath: 'e2e/fixtures.ts' });
});

async function restricted(code: string, filePath: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? [])
    .filter((m) => m.ruleId === 'no-restricted-imports')
    .map((m) => m.message);
}

describe('e2e specs use the guarded test from ./fixtures', () => {
  const MESSAGE = /Import test from '\.\/fixtures'/;

  it('bans test from @playwright/test in a spec', async () => {
    const found = await restricted(
      "import { test } from '@playwright/test';\nvoid test;\n",
      'e2e/shell.spec.ts',
    );
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(MESSAGE);
  });

  it('bans an aliased test import too', async () => {
    expect(
      await restricted("import { test as t } from '@playwright/test';\nvoid t;\n", 'e2e/shell.spec.ts'),
    ).toHaveLength(1);
  });

  it('allows expect and types from @playwright/test in a spec', async () => {
    const code =
      "import { expect, type Page } from '@playwright/test';\nvoid expect;\nexport type P = Page;\n";
    expect(await restricted(code, 'e2e/shell.spec.ts')).toEqual([]);
  });

  it('allows the fixtures file itself to import test', async () => {
    expect(
      await restricted(
        "import { test as base } from '@playwright/test';\nvoid base;\n",
        'e2e/fixtures.ts',
      ),
    ).toEqual([]);
  });

  it('does not touch files outside e2e', async () => {
    expect(
      await restricted("import { test } from '@playwright/test';\nvoid test;\n", 'tests/lint/bidi.test.ts'),
    ).toEqual([]);
  });
});
