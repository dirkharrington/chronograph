import { expect, isPhone, openApp, startTimer, test } from './fixtures';
import type { Page } from '@playwright/test';

const bar = (page: Page, name: 'Elapsed' | 'Remaining') => page.getByRole('progressbar', { name });

async function pickDirection(page: Page, label: 'Fill up' | 'Drain down'): Promise<void> {
  await page.getByRole('button', { name: 'Settings' }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await dialog.getByRole('radio', { name: label }).check();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
}

test.describe('progress bar direction (B20)', () => {
  test('drain shows the remaining time, survives pause, adjust and reload, and ends empty', async ({
    page,
  }) => {
    await openApp(page);
    await startTimer(page, 'tea 4m');
    await page.clock.runFor(60_000);
    await expect(bar(page, 'Elapsed')).toHaveAttribute('aria-valuenow', '25');

    await pickDirection(page, 'Drain down');
    const remaining = bar(page, 'Remaining');
    await expect(remaining).toHaveAttribute('aria-valuenow', '75');
    // The width transition runs on real time; poll until it settles.
    await expect
      .poll(async () => {
        const track = (await remaining.boundingBox())?.width ?? 0;
        const fill = (await remaining.locator('div').boundingBox())?.width ?? 0;
        return track > 0 ? Math.abs(fill - track * 0.75) : Number.POSITIVE_INFINITY;
      })
      .toBeLessThanOrEqual(1);

    await page.getByRole('button', { name: 'Pause' }).click();
    await page.clock.runFor(30_000);
    await expect(remaining).toHaveAttribute('aria-valuenow', '75');

    await page.getByRole('button', { name: '+1 min' }).click();
    await expect(remaining).toHaveAttribute('aria-valuenow', '80');
    await page.reload();
    await expect(bar(page, 'Remaining')).toHaveAttribute('aria-valuenow', '80');

    await page.getByRole('button', { name: 'Resume' }).click();
    await page.clock.runFor(240_000);
    await expect(page.getByTestId('times-up')).toBeVisible();
    await expect(page.locator('[role=progressbar]')).toHaveAttribute('aria-valuenow', '0');
    await page.getByRole('button', { name: 'Stop' }).click();
    await expect(page.locator('[role=progressbar]')).toHaveAttribute('aria-valuenow', '0');
  });

  test('positive control: a timer that stays running with fill-to-drain unchanged sees 62 after 30 s more', async ({
    page,
  }) => {
    await openApp(page);
    await startTimer(page, 'tea 4m');
    await page.clock.runFor(60_000);
    await pickDirection(page, 'Drain down');
    await expect(bar(page, 'Remaining')).toHaveAttribute('aria-valuenow', '75');
    // 90 s of 240 s is 37.5 % elapsed; the bar rounds that to 38, so draining reads 100 - 38 = 62 and not 63.
    await page.clock.runFor(30_000);
    await expect(bar(page, 'Remaining')).toHaveAttribute('aria-valuenow', '62');
  });

  test('another tab follows the change without a reload', async ({ page }) => {
    await openApp(page);
    await startTimer(page, 'tea 4m');
    const second = await page.context().newPage();
    await second.goto('./');
    await expect(bar(second, 'Elapsed')).toBeVisible();
    await pickDirection(page, 'Drain down');
    await expect(bar(second, 'Remaining')).toBeVisible();
    await second.close();
  });

  test('existing users (no display key) see Elapsed, and an old settings string is never rewritten', async ({
    page,
  }) => {
    const settings = {
      version: 1,
      soundId: 'chime',
      volume: 70,
      backgroundId: 'plain',
      theme: 'system',
      notificationsEnabled: false,
    };
    await openApp(page, { seed: { 'chronograph.settings': settings } });
    await startTimer(page, 'tea 4m');
    await expect(bar(page, 'Elapsed')).toBeVisible();
    const before = await page.evaluate("localStorage.getItem('chronograph.settings')");
    await pickDirection(page, 'Drain down');
    await expect(bar(page, 'Remaining')).toBeVisible();
    expect(await page.evaluate("localStorage.getItem('chronograph.settings')")).toBe(before);
    expect(await page.evaluate("localStorage.getItem('chronograph.display')")).toContain('drain');
  });

  test('phone: both radios are at least 44 x 44 px and nothing scrolls sideways', async ({
    page,
  }, testInfo) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Settings' }).click();
    const group = page.getByRole('group', { name: 'Progress bar' });
    await group.scrollIntoViewIfNeeded();
    for (const name of ['Fill up', 'Drain down']) {
      const box = await group
        .getByRole('radio', { name })
        .locator('xpath=ancestor::label')
        .boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(44);
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
    if (isPhone(testInfo.project.name)) {
      const overflow = await page.evaluate(
        'document.documentElement.scrollWidth - document.documentElement.clientWidth',
      );
      expect(overflow).toBeLessThanOrEqual(0);
    }
  });
});
