import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import jsxA11y from 'eslint-plugin-jsx-a11y';

// Selector builders for no-restricted-syntax (T1). A call's method can be written as a dot name, a
// bracket literal or a template literal; an attribute name as a literal or a template literal.
const methodSelectors = (name) => [
  `[callee.computed=false][callee.property.name='${name}']`,
  `[callee.computed=true][callee.property.value='${name}']`,
  `[callee.computed=true][callee.property.type='TemplateLiteral'][callee.property.quasis.0.value.raw='${name}']`,
];
const attrNameSelectors = (index) => [
  `[arguments.${index}.value=/^(srcdoc|on.*)$/i]`,
  `[arguments.${index}.type='TemplateLiteral'][arguments.${index}.quasis.0.value.raw=/^(srcdoc|on)/i]`,
];
const documentObjects = [
  "[callee.object.name='document']",
  "[callee.object.type='MemberExpression'][callee.object.computed=false][callee.object.property.name='document']",
  "[callee.object.type='MemberExpression'][callee.object.computed=true][callee.object.property.value='document']",
  "[callee.object.type='MemberExpression'][callee.object.computed=true][callee.object.property.type='TemplateLiteral'][callee.object.property.quasis.0.value.raw='document']",
];
const restrictedSyntax = [
  {
    selector: 'JSXAttribute[name.name=/^srcdoc$/i]',
    message: 'The JSX srcDoc attribute injects markup into an iframe.', // team-ok: this line bans the API, it does not use it
  },
  ...[
    ['setAttribute', 0],
    ['setAttributeNS', 1],
  ].flatMap(([name, index]) =>
    methodSelectors(name).flatMap((method) =>
      attrNameSelectors(index).map((attr) => ({
        selector: `CallExpression${method}${attr}`,
        message: `${name} with srcdoc or an on* name injects markup or script.`, // team-ok: this line bans the API, it does not use it
      })),
    ),
  ),
  ...['write', 'writeln'].flatMap((name) =>
    documentObjects.flatMap((object) =>
      methodSelectors(name).map((method) => ({
        selector: `CallExpression${object}${method}`,
        message: `document.${name} is not allowed.`, // team-ok: this line bans the API, it does not use it
      })),
    ),
  ),
];
// Ways to reach Playwright without a static import: import(), require() and createRequire(...)(). The source may be
// a string literal or a template literal.
const playwrightSource = '/^(@playwright\\/test|playwright)(\\/|$)/';
const sourceMatches = (path) => [
  `[${path}.value=${playwrightSource}]`,
  `[${path}.type='TemplateLiteral'][${path}.quasis.0.value.raw=${playwrightSource}]`,
];
// createRequire and process.getBuiltinModule('module') can be aliased, so the names themselves are banned.
const requireFactorySelectors = [
  'MemberExpression[computed=false][property.name=/^(createRequire|getBuiltinModule)$/]',
  'MemberExpression[computed=true][property.value=/^(createRequire|getBuiltinModule)$/]',
  'Property[key.name=/^(createRequire|getBuiltinModule)$/]',
].map((selector) => ({
  selector,
  message: 'createRequire and getBuiltinModule can load Playwright without the guard.',
}));
const playwrightSourceSelectors = [
  ...requireFactorySelectors,
  ...sourceMatches('source').map((match) => ({
    selector: `ImportExpression${match}`,
    message: "Dynamic import of Playwright skips the guard: import test from './fixtures'.",
  })),
  ...sourceMatches('arguments.0').flatMap((match) =>
    [
      "[callee.type='CallExpression'][callee.callee.name='createRequire']",
      "[callee.type='CallExpression'][callee.callee.property.name='createRequire']",
      "[callee.name='require']",
    ].map((callee) => ({
      selector: `CallExpression${callee}${match}`,
      message: "require of Playwright skips the guard: import test from './fixtures'.",
    })),
  ),
];
// Specs must not forge the guard annotation, shadow the `csp` fixture, or open a second browser context (which the
// guard never sees). e2e/fixtures.ts is exempt; the reporter may name the annotation (see the block below).
const forgeSelectors = [
  {
    selector: "Literal[value='csp-guard']",
    message: "The 'csp-guard' annotation is added only by e2e/fixtures.ts.",
  },
  {
    selector: 'TemplateElement[value.raw=/csp-guard/]',
    message: "The 'csp-guard' annotation is added only by e2e/fixtures.ts.",
  },
];
const guardBypassSelectors = [
  ...[
    "Property[computed=false][key.name='csp']",
    "Property[key.type='Literal'][key.value='csp']",
    "Property[computed=true][key.type='TemplateLiteral'][key.quasis.0.value.raw='csp']",
  ].map((key) => ({
    selector: `CallExpression[callee.property.name=/^(extend|use)$/] > ObjectExpression > ${key}`,
    message: 'Do not set the csp fixture in test.extend or use: it is the CSP guard.',
  })),
  ...['name', 'property.name'].flatMap((browser) =>
    [
      `CallExpression[callee.object.${browser}='browser'][callee.property.name=/^(newContext|newPage)$/]`,
      `CallExpression[callee.object.${browser}='browser'][callee.computed=true][callee.property.value=/^(newContext|newPage)$/]`,
    ].map((selector) => ({
      selector,
      message: 'browser.newContext and browser.newPage open a context without the CSP guard.',
    })),
  ),
];
// Broad bans on things no spec uses: they are the routes to a second context, a re-based test or a launched browser.
const broadGuardSelectors = [
  ...[
    "MemberExpression[computed=false][property.name='extend']",
    "MemberExpression[computed=true][property.value='extend']",
    "MemberExpression[computed=true][property.type='TemplateLiteral'][property.quasis.0.value.raw='extend']",
  ].map((selector) => ({
    selector,
    message: 'Do not call .extend in a spec: it can rebuild test without the CSP guard.',
  })),
  ...[
    'Property[computed=false][key.name=/^(browser|browserType|playwright|chromium|firefox|webkit)$/]',
    'Property[key.type="Literal"][key.value=/^(browser|browserType|playwright|chromium|firefox|webkit)$/]',
  ].map((key) => ({
    selector: `ObjectPattern > ${key}`,
    message:
      'Do not take the browser, browserType or playwright fixtures: they can open an unguarded context.',
  })),
  ...[
    "CallExpression[callee.computed=false][callee.property.name='browser']",
    "CallExpression[callee.computed=true][callee.property.value='browser']",
  ].map((selector) => ({
    selector,
    message: 'Do not call .browser(): it reaches the browser and can open an unguarded context.',
  })),
  ...[
    'MemberExpression[computed=false][property.name=/^(chromium|firefox|webkit)$/]',
    'MemberExpression[computed=true][property.value=/^(chromium|firefox|webkit)$/]',
  ].map((selector) => ({
    selector,
    message: 'Do not launch a browser in a spec: it would not carry the CSP guard.',
  })),
];
const ajvPattern = {
  group: ['ajv', 'ajv/*'],
  message: 'ajv compiles schemas with new Function; do not import it in production code.',
};
// Test-only packages must not reach the production bundle (ASVS V14.2).
const testPackagesPattern = {
  group: [
    'axe-core',
    'axe-core/**',
    '@axe-core/**',
    'vitest',
    'vitest/**',
    '@vitest/**',
    '@testing-library/**',
    'jsdom',
    'jsdom/**',
    '@playwright/test',
    '@playwright/test/**',
    'playwright',
    'playwright/**',
  ],
  message: 'Test-only package: import it only from *.test.* files, src/test/**, tests/ or e2e/.',
};

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'playwright-report', 'test-results', 'dev-dist', '.claude'] },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      globals: { ...globals.browser },
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    files: ['**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}'],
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
      'no-restricted-syntax': ['error', ...restrictedSyntax],
    },
  },
  {
    // ajv compiles schemas with new Function; only tests may use it (W2A review).
    files: ['**/*.{ts,tsx,js,jsx,mjs,cjs,mts,cts}'],
    ignores: ['tests/**', 'e2e/**', 'src/test/**', '**/*.test.{ts,tsx,js,jsx}'],
    rules: { 'no-restricted-imports': ['error', { patterns: [ajvPattern] }] },
  },
  {
    // Test helpers must never ship in the production bundle.
    files: ['src/**/*.{ts,tsx,js,jsx,mjs,cjs,mts,cts}'],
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
            ajvPattern,
            testPackagesPattern,
          ],
        },
      ],
    },
  },
  {
    // Everything under e2e/ except fixtures.ts must get `test` from ./fixtures, which carries the CSP-violation
    // guard. The block covers helpers too (a re-export from e2e/helper.ts would hand a spec the raw test), and
    // bans the routes around a static import: dynamic import(), require and createRequire(...)().
    files: ['e2e/**/*.{ts,tsx,mts,cts,js,mjs,cjs}'],
    ignores: ['e2e/fixtures.ts'], // fixtures.ts builds `test` from Playwright's
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            ...['playwright', 'playwright-core'].map((name) => ({
              name,
              message:
                'Launching Playwright directly skips the guard: import test from ./fixtures.',
            })),
            ...['@playwright/test', 'playwright/test'].map((name) => ({
              name,
              importNames: ['test', 'default'],
              message: "Import test from './fixtures': it fails the test on a CSP violation.",
            })),
            ...['module', 'node:module'].map((name) => ({
              name,
              importNames: ['createRequire', 'default'],
              message:
                'createRequire can load Playwright without the guard: import test from ./fixtures.',
            })),
          ],
          patterns: [
            {
              group: ['**/reporters', '**/reporters/**'],
              message: 'Only e2e/fixtures.ts may import a reporter.',
            },
            {
              group: ['playwright/lib/*', 'playwright/lib/**', '@playwright/test/lib/*'],
              message:
                "Playwright internals expose an unguarded test: import test from './fixtures'.",
            },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        ...restrictedSyntax,
        ...playwrightSourceSelectors,
        ...forgeSelectors,
        ...guardBypassSelectors,
        ...broadGuardSelectors,
      ],
    },
  },
  {
    // The reporter checks for the annotation, so it must name it.
    files: ['e2e/reporters/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...restrictedSyntax,
        ...playwrightSourceSelectors,
        ...guardBypassSelectors,
        ...broadGuardSelectors,
      ],
    },
  },
  {
    files: ['**/*.{js,jsx,mjs,cjs}'],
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
