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
    include: ['src/**/*.test.{ts,tsx,mts,cts}', 'tests/**/*.test.{ts,tsx,mts,cts}'],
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
  },
});
