// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { ruleIds, setupEslintHarness } from './support/eslint-harness';
import { bannedLines, importAll, testPackages } from './support/test-packages';

setupEslintHarness();

describe('security lint rules (imports and sinks)', () => {
  it.each(['src/theme/theme.ts', 'src/__probe__.js', 'src/__probe__.jsx', 'vite.config.ts'])(
    'bans importing ajv and ajv subpaths from production file %s',
    async (filePath) => {
      for (const spec of ['ajv', 'ajv/dist/2020', 'ajv/dist/jtd']) {
        const code = `import A from '${spec}';\nvoid A;\n`;
        expect(await ruleIds(code, filePath)).toContain('no-restricted-imports');
      }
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

  it('allows the src/test import in a .js test file', async () => {
    const code = "import { x } from './test/setup';\nvoid x;\n";
    expect(await ruleIds(code, 'src/theme/a.test.js')).not.toContain('no-restricted-imports');
  });
});
