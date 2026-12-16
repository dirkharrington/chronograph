import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // vite-plugin-pwa (F20) provides this virtual module at build time; tests resolve it to an inert stub and mock it.
    alias: {
      'virtual:pwa-register/react': resolve(import.meta.dirname, 'src/test/fakes/pwaRegister.ts'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    // Test files are listed per project below (extends: true would merge, not replace, a root include).
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx,mts,cts}'],
      exclude: [
        'src/main.tsx', // entry/bootstrap: mounts React into #root, no logic
        'src/**/*.d.{ts,mts,cts}', // type-only declarations
        'src/platform/types.ts', // type-only
        'src/test/**', // test helpers
        'src/**/*.test.{ts,tsx,mts,cts}', // the tests themselves
      ],
      reporter: ['text', 'html'],
      thresholds: { statements: 100, branches: 100, functions: 100, lines: 100 },
    },
    // Worker pools, measured on npm run test:ci (both halves in parallel, 15 cores): the default forks pool 7.2-7.4 s,
    // threads 6.6-6.9 s, vmThreads for the app tests about 5.8 s. vmThreads reuses one module context setup per worker
    // instead of a fresh process per file. pwa.test.ts stubs the global location, which a VM context won't let a test
    // redefine, so it runs on threads with the tooling tests. Coverage and its thresholds stay global.
    projects: [
      {
        extends: true,
        test: {
          name: 'app-vm',
          pool: 'vmThreads',
          include: ['src/**/*.test.{ts,tsx,mts,cts}'],
          exclude: ['src/pwa/pwa.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'threads',
          pool: 'threads',
          include: ['src/pwa/pwa.test.ts', 'tests/**/*.test.{ts,tsx,mts,cts}'],
        },
      },
    ],
  },
});
