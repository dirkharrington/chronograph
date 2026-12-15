import { eslint } from './eslint-harness';

export const testPackages = [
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
export const importAll = (form: 'import' | 'reexport' | 'type'): string =>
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
export const bannedLines = async (code: string, filePath: string): Promise<number> => {
  const [result] = await eslint.lintText(code, { filePath });
  const lines = (result?.messages ?? [])
    .filter((m) => m.ruleId === 'no-restricted-imports')
    .map((m) => m.line);
  return new Set(lines).size;
};
