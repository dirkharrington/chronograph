// ESLint 10 looks up the config from each file's directory, so this file applies to .github/scripts/**.
// It is the root config plus one block: plain-Node .mjs scripts (check-dist.mjs, D2) are outside the
// TypeScript project, so they get the same treatment as .js files there (no type-aware rules, Node globals).
import globals from 'globals';
import tseslint from 'typescript-eslint';
import root from '../../eslint.config.js';

export default tseslint.config(...root, {
  files: ['**/*.mjs'],
  extends: [tseslint.configs.disableTypeChecked],
  languageOptions: { globals: { ...globals.node } },
  rules: { 'no-console': 'error' },
});
