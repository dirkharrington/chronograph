import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/main.tsx', // entry/bootstrap: mounts React into #root, no logic
        'src/**/*.d.ts', // type-only declarations
        'src/platform/types.ts', // type-only
        'src/test/**', // test helpers
        'src/**/*.test.{ts,tsx}', // the tests themselves
      ],
      reporter: ['text', 'html'],
      thresholds: { statements: 100, branches: 100, functions: 100, lines: 100 },
    },
  },
});
