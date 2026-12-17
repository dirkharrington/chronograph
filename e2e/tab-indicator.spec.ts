import type { Page } from '@playwright/test';
import { expect, openApp, startTimer, test } from './fixtures';

const ICONS = [
  'favicon.svg',
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => `favicon-progress-${n}.svg`),
  'favicon-alert.svg',
];

/** Records Badging API calls on Navigator.prototype (or removes the API) before the page script runs. */
async function installBadge(page: Page, present: boolean): Promise<void> {
  await page.addInitScript(`(() => {
    window.__badge = [];
    if (${JSON.stringify(!present)}) {
      Reflect.deleteProperty(Navigator.prototype, 'setAppBadge');
      Reflect.deleteProperty(Navigator.prototype, 'clearAppBadge');
      return;
    }
    Object.defineProperty(Navigator.prototype, 'setAppBadge', {
      configurable: true,
      value(n) { window.__badge.push(n === undefined ? 'flag' : n); return Promise.resolve(); },
    });
    Object.defineProperty(Navigator.prototype, 'clearAppBadge', {
      configurable: true,
      value() { window.__badge.push('clear'); return Promise.resolve(); },
    });
  })()`);
}

const href = (page: Page) =>
  page.evaluate<string>(`document.querySelector('link[rel="icon"]').getAttribute('href')`);
const badge = async (page: Page) =>
  (await page.evaluate<(string | number)[]>('window.__badge')).at(-1);

async function flow(page: Page, withApi: boolean): Promise<void> {
  const errors: Error[] = [];
  page.on('pageerror', (e) => errors.push(e));
  await installBadge(page, withApi);
  await openApp(page);
  expect(await href(page)).toMatch(/icons\/favicon\.svg$/);
  if (withApi) expect(await page.evaluate<string[]>('window.__badge')).toEqual(['clear']);
  else expect(await page.evaluate<boolean>(`'setAppBadge' in navigator`)).toBe(false);

  await startTimer(page, '80s');
  // The default progress direction is 'fill' (B20): the ring starts empty and fills.
  await expect.poll(() => href(page)).toMatch(/icons\/favicon-progress-0\.svg$/);
  if (withApi) expect(await badge(page)).toBe(2);

  await page.clock.runFor(20_000);
  await expect.poll(() => href(page)).toMatch(/icons\/favicon-progress-2\.svg$/);
  if (withApi) expect(await badge(page)).toBe(1);

  await page.getByRole('button', { name: 'Pause' }).click();
  await page.clock.runFor(10_000);
  expect(await href(page)).toMatch(/icons\/favicon-progress-2\.svg$/);
  await page.getByRole('button', { name: 'Resume' }).click();
  await page.clock.runFor(60_000);
  const alert = page.getByTestId('times-up');
  await expect(alert).toBeVisible();
  await expect.poll(() => href(page)).toMatch(/icons\/favicon-alert\.svg$/);
  if (withApi) expect(await badge(page)).toBe('flag');

  await alert.getByRole('button', { name: 'Stop' }).click();
  await expect.poll(() => href(page)).toMatch(/icons\/favicon\.svg$/);
  if (withApi) expect(await badge(page)).toBe('clear');
  expect(errors).toEqual([]);
}

test.describe('tab indicator', () => {
  test('icon and badge follow the timer', async ({ page }) => {
    await flow(page, true);
  });

  test('the same flow runs without a Badging API', async ({ page }) => {
    await flow(page, false);
  });

  test('all ten icons are served as SVG', async ({ page }) => {
    await page.goto('./');
    for (const file of ICONS) {
      const response = await page.request.get(`./icons/${file}`);
      expect(response.status(), file).toBe(200);
      expect(response.headers()['content-type'], file).toContain('image/svg+xml');
    }
  });

  test('icons are served from the precache offline', async ({ page, context }) => {
    await page.goto('./');
    await expect(page.getByTestId('toast-offline-ready')).toHaveText('Ready to work offline');
    await page.reload();
    expect(await page.evaluate<boolean>('navigator.serviceWorker.controller !== null')).toBe(true);
    await context.setOffline(true);
    for (const file of ['favicon-progress-3.svg', 'favicon-alert.svg']) {
      const status = await page.evaluate<number>(
        `fetch(${JSON.stringify(`./icons/${file}`)}).then((r) => r.status)`,
      );
      expect(status, file).toBe(200);
    }
  });
});
