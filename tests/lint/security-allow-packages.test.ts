// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { setupEslintHarness } from './support/eslint-harness';
import { bannedLines, importAll } from './support/test-packages';

setupEslintHarness();

describe('security lint rules (test-only packages in test files)', () => {
  it.each(['src/theme/a.test.ts', 'src/theme/a.test.js', 'src/test/helper.ts', 'tests/x.test.ts'])(
    'allows test-only packages in test file %s',
    async (filePath) => {
      expect(await bannedLines(importAll('import'), filePath)).toBe(0);
    },
  );
});
