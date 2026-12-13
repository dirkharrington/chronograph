import type { Page } from '@playwright/test';
import { expect, expectNoAxeViolations, openApp, test } from './fixtures';

test.use({ reducedMotion: 'reduce' });

async function scrollToBottom(page: Page): Promise<void> {
  await page.getByRole('dialog', { name: 'Settings' }).hover();
  await page.mouse.wheel(0, 5000);
}

async function openSettingsAtCredits(page: Page) {
  await openApp(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await expect(dialog).toBeVisible();
  await dialog.getByText('Credits', { exact: true }).click();
  await scrollToBottom(page);
  return dialog;
}

test.describe('settings header stays pinned', () => {
  test('Close is in view and clickable after scrolling to Credits, and closes the dialog', async ({
    page,
  }) => {
    const dialog = await openSettingsAtCredits(page);
    const close = dialog.getByRole('button', { name: 'Close' });
    await expect(close).toBeInViewport({ ratio: 1 });
    const box = await close.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
    await close.click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('button', { name: 'Settings' })).toBeFocused();
  });

  test('tabbing to the last control leaves it below the header', async ({ page }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Settings' }).click();
    const dialog = page.getByRole('dialog', { name: 'Settings' });
    await dialog.getByText('Credits', { exact: true }).click();
    const close = dialog.getByRole('button', { name: 'Close' });
    // Walk forward until focus is on the last focusable control in the dialog.
    const last = dialog.locator('summary, button, input, a').last();
    for (let i = 0; i < 80; i += 1) {
      await page.keyboard.press('Tab');
      if ((await last.and(page.locator(':focus')).count()) > 0) break;
    }
    await expect(last).toBeFocused();
    const headerBottom = (await close.boundingBox())!.y + (await close.boundingBox())!.height;
    const lastBox = (await last.boundingBox())!;
    expect(lastBox.y).toBeGreaterThanOrEqual(headerBottom);
    await expect(last).toBeInViewport();
  });

  for (const theme of ['Light', 'Dark']) {
    test(`axe-clean while scrolled, ${theme} theme`, async ({ page }) => {
      const dialog = await openSettingsAtCredits(page);
      await page.getByRole('radio', { name: theme, exact: true }).check();
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme.toLowerCase());
      await scrollToBottom(page);
      await expect(dialog).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }
});
