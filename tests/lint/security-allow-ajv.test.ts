// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { ruleIds, setupEslintHarness } from './support/eslint-harness';

setupEslintHarness();

describe('security lint rules (ajv in test-only files)', () => {
  it.each(['tests/assets/x.test.ts', 'src/theme/a.test.ts', 'src/test/helper.ts', 'e2e/x.ts'])(
    'allows importing ajv in test-only file %s',
    async (filePath) => {
      const code = "import A from 'ajv';\nvoid A;\n";
      expect(await ruleIds(code, filePath)).not.toContain('no-restricted-imports');
    },
  );
});
