import { defineConfig, devices } from '@playwright/test';
import { resolveBase } from './config/base.ts';
import { resolveE2eServerCommand } from './config/e2eServer.ts';
import { resolveE2eTls } from './config/e2eTls.ts';

const base = resolveBase(process.env);
// With the e2e TLS pair (CI's WebKit run, design 10.1) the server is https and desktop-webkit is the only project, so
// WebKit can't run over http and Chromium and Firefox never meet the e2e CA. Without it: http, as before.
const tls = resolveE2eTls(process.env) !== null;
const origin = `${tls ? 'https' : 'http'}://localhost:4173${base}`;

export default defineConfig({
  testDir: './e2e',
  // Only *.spec.ts files are specs, so the lint rule on e2e/**/*.spec.ts covers every one that runs.
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 2 : 0,
  // CI runners have 4 vCPU; the default (50%) would use 2. Locally the default is unchanged.
  ...(process.env['CI'] ? { workers: 4 } : {}),
  reporter: [['list'], ['html', { open: 'never' }], ['./e2e/reporters/csp-guard-reporter.ts']],
  use: {
    baseURL: origin,
    trace: 'on-first-retry',
    // Fixed zone and locale so "Ended at HH:MM" and titles are the same on every machine.
    timezoneId: 'UTC',
    locale: 'en-GB',
  },
  webServer: {
    command: resolveE2eServerCommand(process.env),
    url: origin,
    reuseExistingServer: !process.env['CI'],
  },
  projects: tls
    ? [
        {
          name: 'desktop-webkit',
          use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 800 } },
        },
      ]
    : [
        {
          name: 'desktop',
          use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
        },
        {
          name: 'desktop-firefox',
          use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 800 } },
        },
        {
          name: 'phone',
          use: {
            ...devices['Desktop Chrome'],
            viewport: { width: 360, height: 780 },
            hasTouch: true,
            isMobile: true,
          },
          // Desktop-only files are never listed for phone, so --shard counts only tests that run. Their runtime
          // skips stay as the guard (they also keep desktop-firefox out).
          testIgnore: ['**/photo-contrast.spec.ts'],
        },
      ],
});
