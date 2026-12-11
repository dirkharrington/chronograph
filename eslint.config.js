import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import jsxA11y from 'eslint-plugin-jsx-a11y';

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'playwright-report', 'test-results', 'dev-dist'] },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      globals: { ...globals.browser },
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    files: ['**/*.{js,jsx,ts,tsx}'],
    plugins: { react, 'react-hooks': reactHooks, 'jsx-a11y': jsxA11y },
    settings: { react: { version: '19.3' } },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.flatConfigs.recommended.rules,
      // Threat model: no HTML injection, no dynamic code execution.
      'react/no-danger': 'error',
      'react/no-danger-with-children': 'error',
      'react/jsx-no-script-url': 'error',
      'react/jsx-no-target-blank': 'error',
      'no-console': ['error', { allow: ['error'] }],
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-script-url': 'error',
      '@typescript-eslint/no-implied-eval': 'error',
      'no-restricted-properties': [
        'error',
        { property: 'innerHTML', message: 'Use React or text nodes, never innerHTML.' }, // team-ok: this line bans the API, it does not use it
        { property: 'outerHTML', message: 'Use React or text nodes, never outerHTML.' }, // team-ok: this line bans the API, it does not use it
        { property: 'insertAdjacentHTML', message: 'Use React or text nodes.' }, // team-ok: this line bans the API, it does not use it
        { property: 'createContextualFragment', message: 'Parses markup; use text nodes.' }, // team-ok: this line bans the API, it does not use it
        { property: 'srcdoc', message: 'Iframe srcdoc injects markup.' }, // team-ok: this line bans the API, it does not use it
        { property: 'setHTMLUnsafe', message: 'Parses markup without sanitising; use text nodes.' }, // team-ok: this line bans the API, it does not use it
        {
          property: 'parseHTMLUnsafe',
          message: 'Parses markup without sanitising; use text nodes.',
        }, // team-ok: this line bans the API, it does not use it
        { property: 'parseFromString', message: 'DOMParser parses untrusted markup; avoid.' }, // team-ok: this line bans the API, it does not use it
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "CallExpression[callee.property.name='setAttribute'][arguments.0.type='Literal'][arguments.0.value=/^(srcdoc|on.*)$/i]",
          message: 'setAttribute with srcdoc or an on* name injects markup or script.', // team-ok: this line bans the API, it does not use it
        },
        {
          selector: "CallExpression[callee.object.name='document'][callee.property.name='write']",
          message: 'document.write is not allowed.', // team-ok: this line bans the API, it does not use it
        },
        {
          selector: "CallExpression[callee.object.name='document'][callee.property.name='writeln']",
          message: 'document.writeln is not allowed.', // team-ok: this line bans the API, it does not use it
        },
      ],
    },
  },
  {
    // Test helpers must never ship in the production bundle.
    files: ['src/**/*.{ts,tsx,js,jsx}'],
    ignores: ['src/test/**', 'src/**/*.test.{ts,tsx,js,jsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/test', '**/test/**'],
              message: 'Non-test code must not import src/test.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.{js,jsx}'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: {
      globals: { ...globals.node },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
  {
    files: ['vite.config.ts', 'vitest.config.ts', 'playwright.config.ts', 'e2e/**/*.ts'],
    languageOptions: { globals: { ...globals.node } },
  },
);
