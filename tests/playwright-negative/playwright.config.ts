import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

// Runs only from e2e/csp-guard-reporter.spec.ts. No web server: the specs need no app.
export default defineConfig({
  testDir: '.',
  testMatch: '**/*.spec.ts',
  retries: 1,
  // Its own output dir, so the nested run never touches the outer run's test-results.
  outputDir:
    process.env['NEGATIVE_CONTROL_OUTPUT'] ?? join(tmpdir(), 'chronograph-negative-control'),
  reporter: [['line'], ['../../e2e/reporters/csp-guard-reporter.ts']],
  projects: [{ name: 'one' }, { name: 'two' }],
});
