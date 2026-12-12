import { defineConfig, devices } from '@playwright/test';
import { resolveBase } from './config/base.ts';

const base = resolveBase(process.env);

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 2 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:4173${base}`,
    trace: 'on-first-retry',
    // Fixed zone and locale so "Ended at HH:MM" and titles are the same on every machine.
    timezoneId: 'UTC',
    locale: 'en-GB',
  },
  webServer: {
    command: 'npm run build && npm run preview -- --strictPort',
    url: `http://localhost:4173${base}`,
    reuseExistingServer: !process.env['CI'],
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'phone',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 360, height: 780 },
        hasTouch: true,
        isMobile: true,
      },
    },
  ],
});
