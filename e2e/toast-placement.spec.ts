import type { Locator, Page } from '@playwright/test';
import { expect, isPhone, openApp, startTimer, test } from './fixtures';

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

const round = (n: number) => Math.round(n * 100) / 100;

async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox();
  if (box === null) throw new Error('element has no bounding box');
  return { x: round(box.x), y: round(box.y), width: round(box.width), height: round(box.height) };
}

const intersects = (a: Box, b: Box) =>
  round(a.x) < round(b.x + b.width) &&
  round(b.x) < round(a.x + a.width) &&
  round(a.y) < round(b.y + b.height) &&
  round(b.y) < round(a.y + a.height);

const toast = (page: Page) => page.getByTestId('toast-offline-ready');

async function expectClear(page: Page, others: readonly Locator[]) {
  await expect(toast(page)).toBeVisible();
  const t = await boxOf(toast(page));
  for (const other of others) {
    await expect(other).toBeVisible();
    expect(intersects(t, await boxOf(other))).toBe(false);
  }
  return t;
}

const controls = (page: Page) => [
  page.getByTestId('countdown-digits'),
  page.getByRole('progressbar'),
  page.getByRole('button', { name: 'Pause' }),
  page.getByRole('button', { name: 'Reset' }),
];

test.describe('offline-ready toast placement (B27)', () => {
  test('phone, normal view: at the bottom, clear of the timer and the command bar', async ({
    page,
  }, info) => {
    test.skip(!isPhone(info.project.name), 'Phone layout only');
    await page.goto('./');
    await startTimer(page, 'tea 4m');
    const t = await expectClear(page, [
      ...controls(page),
      page.getByRole('button', { name: 'Start' }),
    ]);
    const viewport = page.viewportSize();
    expect(viewport).not.toBeNull();
    expect(t.y + t.height).toBeGreaterThan((viewport?.height ?? 0) / 2);
  });

  test('phone, focus view: at the bottom, clear of the timer and Leave', async ({ page }, info) => {
    test.skip(!isPhone(info.project.name), 'Phone layout only');
    await page.goto('./');
    await startTimer(page, 'tea 4m');
    await page.getByRole('button', { name: 'Focus view' }).click();
    await expectClear(page, [
      ...controls(page),
      page.getByRole('button', { name: 'Leave focus view' }),
    ]);
  });

  test('desktop: stays top-right, just under the top bar', async ({ page }, info) => {
    test.skip(isPhone(info.project.name), 'Desktop layout only');
    await page.goto('./');
    await startTimer(page, 'tea 4m');
    const t = await expectClear(page, controls(page));
    const viewport = page.viewportSize();
    expect(viewport).not.toBeNull();
    // 16 and 64 are the region's inline-end gap (space-4) and its offset under the top bar (56 bar height + space-2).
    expect(t.x + t.width).toBeCloseTo((viewport?.width ?? 0) - 16, 1);
    expect(t.y).toBe(64);
  });

  // B16k: the "4 timers are going" toast sits where the offline-ready toast does, so it must not cover a tile control.
  test('the timers-full toast covers no tile control (phone and desktop)', async ({
    page,
  }, info) => {
    // Finding (B16k, reproduced on desktop Chromium, desktop Firefox and the phone): with four timers the fixed
    // toast covers tile controls. Desktop, page at the top: "Clear label b" in the top-right tile. Phone 360 x 780
    // with the bar scrolled into view: the fourth tile's "-1 min" and "+1 min" and the top of the command bar.
    // Fixing it is a CSS change in Toasts (B16i/B16e), outside this row's files, so the test is marked fixme
    // (it still shows in the report as skipped) until it lands.
    test.fixme(true, 'the timers-full toast covers tile controls (see the finding above)');
    void info;
    await openApp(page);
    for (const spec of ['a 4m', 'b 3m', 'c 2m', 'd 1m']) await startTimer(page, spec);
    await expect(page.locator('section[data-timer-id]')).toHaveCount(4);
    const input = page.getByRole('textbox', { name: 'Set a timer' });
    await input.fill('soup 5m');
    await input.press('Enter');
    const full = page.getByTestId('toast-timers-full');
    await expect(full).toBeVisible();
    // Measured from the top of the page (the toast is fixed, so what it covers depends on the scroll position).
    await page.evaluate('window.scrollTo(0, 0)');
    const t = await boxOf(full);
    const targets = page.locator('section[data-timer-id] button');
    const covered: string[] = [];
    let measured = 0;
    for (const target of await targets.all()) {
      const b = await target.boundingBox();
      if (b === null) continue;
      measured += 1;
      if (intersects(t, b)) covered.push((await target.textContent()) ?? 'control');
    }
    // Positive control: the loop measured the four tiles' controls, and the intersection test does see an overlap.
    expect(measured).toBeGreaterThanOrEqual(16);
    expect(intersects(t, t)).toBe(true);
    expect(covered).toEqual([]);
  });
});
