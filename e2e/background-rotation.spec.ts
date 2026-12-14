import { readFileSync } from 'node:fs';
import { expect, isPhone, NOW, openApp, startTimer, test } from './fixtures';
import type { Page } from '@playwright/test';

const manifest = JSON.parse(
  readFileSync(new URL('../src/assets/manifest.json', import.meta.url), 'utf8'),
) as { backgrounds: { id: string; tone: 'light' | 'dark' }[] };
const IDS = manifest.backgrounds.map((b) => b.id);
const MIN = 60_000;
const photo = (page: Page) => page.getByTestId('background-photo');

async function openSettings(page: Page) {
  await page.getByRole('button', { name: 'Settings' }).click();
  return page.getByRole('dialog', { name: 'Settings' });
}
async function closeSettings(page: Page) {
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeHidden();
}
async function chooseRotate(page: Page) {
  const dialog = await openSettings(page);
  await dialog.getByRole('radio', { name: 'Rotate' }).check();
  await expect(dialog.getByRole('group', { name: 'Change every' })).toBeVisible();
  await closeSettings(page);
}
/** Number of wrappers in the Background that are actually displayed. */
const displayedLayers = (page: Page) =>
  page.evaluate<number>(
    `[...document.querySelector('[data-testid="background"]').children].filter((n) => getComputedStyle(n).display !== 'none').length`,
  );

test.describe('rotating backgrounds (B18)', () => {
  test('steps through every photo in manifest order, wraps, and never shows Plain', async ({
    page,
  }) => {
    await openApp(page);
    await chooseRotate(page);
    await expect(photo(page)).toHaveAttribute('data-background-id', IDS[0] as string);
    for (let step = 1; step <= IDS.length + 2; step++) {
      await page.clock.runFor(15 * MIN);
      await expect(photo(page)).toHaveAttribute(
        'data-background-id',
        IDS[step % IDS.length] as string,
      );
    }
  });

  test('a reload mid-interval shows the same photo, and the next boundary changes it', async ({
    page,
  }) => {
    await openApp(page);
    await chooseRotate(page);
    await page.clock.runFor(20 * MIN);
    await expect(photo(page)).toHaveAttribute('data-background-id', IDS[1] as string);
    await page.reload();
    await expect(photo(page)).toHaveAttribute('data-background-id', IDS[1] as string);
    await page.clock.runFor(10 * MIN - 1000);
    await expect(photo(page)).toHaveAttribute('data-background-id', IDS[1] as string);
    await page.clock.runFor(1000);
    await expect(photo(page)).toHaveAttribute('data-background-id', IDS[2] as string);
  });

  test('a second tab shows the same photo before and after a boundary', async ({ page }) => {
    await openApp(page);
    await chooseRotate(page);
    const second = await page.context().newPage();
    await second.goto('./');
    await expect(photo(second)).toHaveAttribute('data-background-id', IDS[0] as string);
    await page.clock.runFor(15 * MIN);
    await expect(photo(page)).toHaveAttribute('data-background-id', IDS[1] as string);
    await expect(photo(second)).toHaveAttribute('data-background-id', IDS[1] as string);
    await second.close();
  });

  test('fastForward 2 h lands on the photo the formula gives', async ({ page }) => {
    await openApp(page);
    await chooseRotate(page);
    const rotation = JSON.parse(
      await page.evaluate<string>("localStorage.getItem('chronograph.display')"),
    ) as { rotation: { intervalMinutes: number; anchorAtMs: number; startBackgroundId: string } };
    await page.clock.fastForward(2 * 60 * MIN);
    const now = await page.evaluate<number>('Date.now()');
    const { intervalMinutes, anchorAtMs, startBackgroundId } = rotation.rotation;
    const k = Math.floor((now - anchorAtMs) / (intervalMinutes * MIN));
    const n = IDS.length;
    const expected = IDS[(((IDS.indexOf(startBackgroundId) + k) % n) + n) % n] as string;
    expect(k).toBeGreaterThanOrEqual(8);
    await expect(photo(page)).toHaveAttribute('data-background-id', expected);
  });

  test('picking a photo stops rotation (positive control: 15 min changed it before)', async ({
    page,
  }) => {
    await openApp(page);
    await chooseRotate(page);
    await page.clock.runFor(15 * MIN);
    await expect(photo(page)).toHaveAttribute('data-background-id', IDS[1] as string);

    const dialog = await openSettings(page);
    await dialog.getByRole('radio', { name: 'Mavora Lake' }).check();
    await expect(dialog.getByRole('group', { name: 'Change every' })).toHaveCount(0);
    await closeSettings(page);
    await expect(photo(page)).toHaveAttribute('data-background-id', 'mavora-lake');
    await page.clock.runFor(60 * MIN);
    await expect(photo(page)).toHaveAttribute('data-background-id', 'mavora-lake');
  });

  test('a step leaves the countdown untouched (no DOM mutations), unlike the background', async ({
    page,
  }) => {
    await openApp(page);
    await chooseRotate(page);
    await startTimer(page, 'tea 60m');
    await page.getByRole('button', { name: 'Pause' }).click();
    await expect(page.getByTestId('paused-badge')).toBeVisible();
    await page.clock.runFor(1000); // lets the Sound check notice (B24), if any, settle before observing
    await page.evaluate(`(() => {
      window.__mutations = 0;
      window.__bgMutations = 0;
      const section = document.querySelector('section[aria-labelledby="timer-label"]');
      new MutationObserver((list) => { window.__mutations += list.length; })
        .observe(section, { subtree: true, childList: true, attributes: true, characterData: true });
      new MutationObserver((list) => { window.__bgMutations += list.length; })
        .observe(document.querySelector('[data-testid="background"]'), { subtree: true, childList: true, attributes: true });
    })()`);
    await page.clock.runFor(15 * MIN);
    await expect(photo(page)).toHaveAttribute('data-background-id', IDS[1] as string);
    expect(await page.evaluate('window.__mutations')).toBe(0);
    expect(await page.evaluate<number>('window.__bgMutations')).toBeGreaterThan(0);
  });

  test('reduced motion swaps at once; without it two layers exist right after a step', async ({
    page,
  }) => {
    await openApp(page);
    await chooseRotate(page);
    await page.clock.runFor(15 * MIN);
    await expect(photo(page)).toHaveAttribute('data-background-id', IDS[1] as string);
    expect(await displayedLayers(page)).toBe(2); // positive control
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.runFor(15 * MIN);
    await expect(photo(page)).toHaveAttribute('data-background-id', IDS[2] as string);
    expect(await displayedLayers(page)).toBe(1);
  });

  test('works offline: every photo comes from the service worker, nothing leaves the origin', async ({
    page,
    context,
    baseURL,
    browserName,
  }) => {
    test.skip(
      browserName === 'webkit',
      "WebKit applies the CSP's upgrade-insecure-requests to http://localhost, so the service worker script is fetched over https and cannot be answered by the localhostUpgrade route (Playwright does not route service worker script fetches); the worker never installs in this harness. Offline is covered on Chromium and Firefox, and the live site is https.",
    );
    await page.goto('./');
    await expect(page.getByTestId('toast-offline-ready')).toHaveText('Ready to work offline');
    await page.evaluate('navigator.serviceWorker.ready.then(() => true)');
    await page.reload(); // now controlled by the service worker
    await expect(page.getByRole('banner')).toContainText('Chronograph');
    expect(await page.evaluate<boolean>('navigator.serviceWorker.controller !== null')).toBe(true);
    await context.setOffline(true);

    const base = baseURL ?? '';
    const foreign: string[] = [];
    const failed: string[] = [];
    const images: { url: string; viaSw: boolean }[] = [];
    context.on('request', (r) => {
      if (!r.url().startsWith(base)) foreign.push(r.url());
    });
    context.on('requestfailed', (r) => failed.push(r.url()));
    context.on('response', (r) => {
      if (r.request().resourceType() === 'image')
        images.push({ url: r.url(), viaSw: r.fromServiceWorker() });
    });

    await page.clock.install({ time: NOW });
    await chooseRotate(page);
    await expect(photo(page)).toHaveAttribute('data-background-id', IDS[0] as string);
    for (let step = 1; step <= IDS.length; step++) {
      await page.clock.runFor(15 * MIN);
      await expect(photo(page)).toHaveAttribute(
        'data-background-id',
        IDS[step % IDS.length] as string,
      );
    }
    await expect.poll(() => images.filter((i) => /\.webp$/.test(i.url)).length).toBeGreaterThan(0);
    expect(images.every((i) => i.viaSw)).toBe(true);
    expect(failed).toEqual([]);
    expect(foreign).toEqual([]);
  });

  test('phone: the Rotate tile and interval radios are at least 44 x 44 px, no sideways scroll', async ({
    page,
  }, testInfo) => {
    await openApp(page);
    await chooseRotate(page);
    const dialog = await openSettings(page);
    const boxes = [
      dialog.getByRole('radio', { name: 'Rotate' }).locator('xpath=..'),
      ...['5 min', '15 min', '1 hour'].map((name) =>
        dialog.getByRole('radio', { name, exact: true }).locator('xpath=..'),
      ),
    ];
    for (const box of boxes) {
      await box.scrollIntoViewIfNeeded();
      const b = await box.boundingBox();
      expect(Math.round((b?.width ?? 0) * 100) / 100).toBeGreaterThanOrEqual(44);
      expect(Math.round((b?.height ?? 0) * 100) / 100).toBeGreaterThanOrEqual(44);
    }
    if (isPhone(testInfo.project.name)) {
      expect(
        await page.evaluate(
          'document.documentElement.scrollWidth - document.documentElement.clientWidth',
        ),
      ).toBeLessThanOrEqual(0);
    }
  });
});
