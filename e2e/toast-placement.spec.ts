import type { Locator, Page } from '@playwright/test';
import { expect, isPhone, startTimer, test } from './fixtures';

test.skip(
  ({ browserName }) => browserName === 'webkit',
  'The service worker never installs under WebKit in this harness (see offline.spec.ts), so the toast never appears.',
);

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

  test('phone, focus view: at the bottom, clear of the timer and Leave', async ({
    page,
  }, info) => {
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
    expect(t.x + t.width).toBeCloseTo((viewport?.width ?? 0) - 16, 1);
    expect(t.y).toBe(64);
  });
});
