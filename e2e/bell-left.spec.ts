import type { Locator } from '@playwright/test';
import { expect, openApp, test } from './fixtures';

async function box(locator: Locator) {
  await locator.scrollIntoViewIfNeeded();
  const b = await locator.boundingBox();
  if (b === null) throw new Error('not rendered');
  return b;
}

async function check(page: Parameters<typeof openApp>[0]) {
  await openApp(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  const d = page.getByRole('dialog', { name: 'Settings' });
  await expect(d).toBeVisible();
  const rows = d
    .getByRole('group', { name: 'Alarm sound' })
    .getByRole('listitem')
    .filter({ has: page.getByRole('radio') });
  const n = await rows.count();
  expect(n).toBeGreaterThan(1);
  const lefts: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const row = rows.nth(i);
    const bell = await box(row.getByRole('button', { name: /^Preview / }));
    const choice = await box(row.locator('label'));
    lefts.push(bell.x);
    expect(bell.width).toBeGreaterThanOrEqual(44);
    expect(bell.height).toBeGreaterThanOrEqual(44);
    expect(bell.x + bell.width).toBeLessThanOrEqual(choice.x + 0.5);
  }
  expect(Math.max(...lefts) - Math.min(...lefts)).toBeLessThanOrEqual(1);
}

test.describe('bell left of each sound choice', () => {
  test('desktop', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await check(page);
  });

  test('phone 360', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await check(page);
  });
});
