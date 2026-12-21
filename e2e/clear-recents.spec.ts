import type { Page } from '@playwright/test';
import { expect, openApp, showRecents, startTimer, test, WINDOWS_UA } from './fixtures';

test.use({ userAgent: WINDOWS_UA }); // item 5 uses Alt+Shift, which works everywhere; the UA keeps the rest steady

const dialog = (page: Page) => page.getByRole('alertdialog', { name: 'Clear recent timers?' });
const trigger = (page: Page) => page.getByRole('button', { name: 'Clear recent timers' });
const stored = (page: Page, key: string) =>
  page.evaluate<string | null, string>((k) => localStorage.getItem(k), key);

/** Stops the one running timer, if any: a start now adds a tile instead of replacing it (B16). */
async function stopRunning(page: Page): Promise<void> {
  const stop = page.getByRole('button', { name: 'Stop', exact: true });
  if ((await stop.count()) > 0) await stop.click();
}

/** coffee, then rice, then tea (running): three recents; rice is pinned. */
async function seedThree(page: Page) {
  await openApp(page);
  await startTimer(page, 'rice 15m');
  await stopRunning(page);
  await startTimer(page, 'coffee 3m');
  await stopRunning(page);
  await startTimer(page, 'tea 4m');
  await showRecents(page);
  await page.getByRole('button', { name: 'Pin rice, 15 min' }).click();
  await expect(page.getByRole('button', { name: 'Unpin rice, 15 min' })).toBeVisible();
}

// Rounded to hundredths: Firefox reports fractional sizes (43.99998 px for a 44 px target, commit 9c48479).
const box100 = async (loc: ReturnType<Page['getByRole']>) => {
  const box = await loc.boundingBox();
  return {
    width: Math.round((box?.width ?? 0) * 100) / 100,
    height: Math.round((box?.height ?? 0) * 100) / 100,
  };
};

test.describe('clear all recents', () => {
  test('Esc leaves everything as it was; Clear removes only the unpinned recents', async ({
    page,
  }) => {
    await seedThree(page);
    await expect(page.getByTestId('recent-card')).toHaveCount(3);
    const recentsBefore = await stored(page, 'chronograph.recents');
    const pinsBefore = await stored(page, 'chronograph.pins');

    await trigger(page).click();
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page).getByRole('button', { name: 'Cancel' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.getByTestId('recent-card')).toHaveCount(3);
    await expect(trigger(page)).toBeFocused();
    expect(await stored(page, 'chronograph.recents')).toBe(recentsBefore);

    await trigger(page).click();
    await dialog(page).getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.getByTestId('recent-card')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Unpin rice, 15 min' })).toBeVisible();
    expect(await stored(page, 'chronograph.recents')).toBeNull();
    expect(await stored(page, 'chronograph.pins')).toBe(pinsBefore);
    await expect(page.locator('#recents-heading')).toBeFocused();
    await expect(page.getByTestId('live-announcer')).toHaveText('Recent timers cleared');
    await expect(trigger(page)).toHaveCount(0);
  });

  test('a second page shows only the pin without a reload, and the running timer keeps its name', async ({
    page,
    context,
  }) => {
    await seedThree(page);
    const other = await context.newPage();
    await other.goto(page.url());
    await trigger(page).click();
    await dialog(page).getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(page.getByTestId('recent-card')).toHaveCount(1);
    await showRecents(other);
    await expect(other.getByTestId('recent-card')).toHaveCount(1, { timeout: 10_000 });
    await page.reload();
    await showRecents(page);
    await expect(page.getByTestId('recent-card')).toHaveCount(1);

    // The running timer is untouched.
    await expect(page.locator('#timer-label')).toHaveText('tea');
    expect(await stored(page, 'chronograph.timers')).toContain('tea');
    await other.close();
  });

  test('the running timer keeps counting and its name', async ({ page }) => {
    await openApp(page);
    await startTimer(page, 'tea 4m');
    await showRecents(page);
    const active = await stored(page, 'chronograph.timers');
    await trigger(page).click();
    await dialog(page).getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(page.locator('#timer-label')).toHaveText('tea');
    await expect(page.getByTestId('countdown-digits')).toHaveText('4:00');
    await page.clock.runFor(2000);
    await expect(page.getByTestId('countdown-digits')).toHaveText('3:58');
    expect(await stored(page, 'chronograph.timers')).toBe(active);
  });

  test('shortcuts are off while the dialog is open and back after Cancel', async ({
    page,
  }, info) => {
    test.skip(info.project.name === 'phone', 'Alt+Shift digits are a keyboard shortcut');
    await openApp(page);
    await startTimer(page, 'coffee 3m');
    await stopRunning(page);
    await startTimer(page, 'tea 4m');
    await page
      .getByRole('button', { name: 'Reset' })
      .click()
      .catch(() => undefined);
    await showRecents(page);
    await trigger(page).click();
    await expect(page.locator('#timer-label')).toHaveText('tea');
    await page.keyboard.press('Alt+Shift+Digit2');
    await expect(page.locator('#timer-label')).toHaveText('tea');
    await expect(page.locator('section[data-timer-id]')).toHaveCount(1);
    await dialog(page).getByRole('button', { name: 'Cancel' }).click();
    // Positive control: with the dialog closed the same key adds coffee beside tea.
    await page.keyboard.press('Alt+Shift+Digit2');
    await expect(page.locator('section[data-timer-id]')).toHaveCount(2);
    await expect(page.getByRole('heading', { level: 2, name: 'coffee' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'tea' })).toBeVisible();
  });

  test('a tab that missed the storage event re-reads on focus', async ({ page }) => {
    await openApp(page);
    await startTimer(page, 'tea 4m');
    await showRecents(page);
    await page.evaluate(`(() => {
      const raw = JSON.parse(localStorage.getItem('chronograph.recents') ?? '{}');
      raw.items.push({
        id: '10000001-1e2f-4a3b-8c9d-0e1f2a3b4c5d',
        label: 'stale',
        durationSeconds: 90,
        lastUsedAtMs: 1,
      });
      localStorage.setItem('chronograph.recents', JSON.stringify(raw));
    })()`);
    await expect(page.getByTestId('recent-card')).toHaveCount(1);
    // A write from the same page raises no storage event, so the list only re-reads on the window's focus wake.
    await page.evaluate("window.dispatchEvent(new Event('focus'))");
    await expect(page.getByTestId('recent-card')).toHaveCount(2);
  });

  test('every target is at least 44 x 44 px and the dialog fits', async ({ page }, info) => {
    await openApp(page);
    await startTimer(page, 'tea 4m');
    await showRecents(page);
    const t = await box100(trigger(page));
    expect(t.width).toBeGreaterThanOrEqual(44);
    expect(t.height).toBeGreaterThanOrEqual(44);
    await trigger(page).click();
    for (const name of ['Clear', 'Cancel']) {
      const b = await box100(dialog(page).getByRole('button', { name, exact: true }));
      expect(b.width, name).toBeGreaterThanOrEqual(44);
      expect(b.height, name).toBeGreaterThanOrEqual(44);
    }
    const viewport = page.viewportSize();
    const d = await dialog(page).boundingBox();
    expect((d?.x ?? 0) + (d?.width ?? 0)).toBeLessThanOrEqual((viewport?.width ?? 0) + 0.01);
    if (info.project.name === 'phone') {
      expect(Math.round(((d?.y ?? 0) + (d?.height ?? 0)) * 100) / 100).toBe(viewport?.height);
    }
    const scroll = await page.evaluate<number>(
      'document.documentElement.scrollWidth - document.documentElement.clientWidth',
    );
    expect(scroll).toBeLessThanOrEqual(0);
  });
});
