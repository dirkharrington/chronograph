import { expect, openApp, startTimer, test } from './fixtures';

test.describe('keyboard (design 2.3)', () => {
  test('a printable key outside a field focuses the bar and types it; "/" focuses without typing', async ({
    page,
  }) => {
    await openApp(page);
    const bar = page.getByRole('textbox', { name: 'Set a timer' });
    await page.keyboard.press('t');
    await expect(bar).toBeFocused();
    await expect(bar).toHaveValue('t');
    await page.keyboard.press('Escape'); // in the bar: clear and blur
    await expect(bar).toHaveValue('');
    await expect(bar).not.toBeFocused();
    await page.keyboard.press('/');
    await expect(bar).toBeFocused();
    await expect(bar).toHaveValue('');
  });

  test('Enter in the bar starts the timer and moves focus to the countdown', async ({ page }) => {
    await openApp(page);
    await startTimer(page, 'tea 4m');
    await expect(page.getByRole('region', { name: 'tea' })).toBeFocused();
    await expect(page.getByRole('textbox', { name: 'Set a timer' })).toHaveValue('');
  });

  test('Space toggles pause and Esc stops while running or paused', async ({ page }) => {
    await openApp(page);
    await startTimer(page, 'tea 4m');
    await page.keyboard.press('Space');
    await expect(page.getByTestId('paused-badge')).toBeVisible();
    await page.keyboard.press('Space');
    await expect(page.getByTestId('paused-badge')).toBeHidden();
    await page.keyboard.press('Space');
    await expect(page.getByTestId('paused-badge')).toBeVisible();
    await page.keyboard.press('Escape'); // stop from paused
    await expect(page.getByRole('heading', { level: 1, name: 'Ready' })).toBeVisible();

    await startTimer(page, 'tea 4m');
    await page.keyboard.press('Escape'); // stop from running
    await expect(page.getByRole('heading', { level: 1, name: 'Ready' })).toBeVisible();
  });

  test('Esc closes the settings dialog and leaves the timer running; focus returns to Settings', async ({
    page,
  }) => {
    await openApp(page);
    await startTimer(page, 'tea 4m');
    const settings = page.getByRole('button', { name: 'Settings' });
    await settings.click();
    const dialog = page.getByRole('dialog', { name: 'Settings' });
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape'); // modal: closes the dialog, does not stop the timer behind it
    await expect(dialog).toBeHidden();
    await expect(settings).toBeFocused();
    await expect(page.getByTestId('paused-badge')).toBeHidden();
    await expect(page.getByRole('heading', { level: 1, name: 'tea' })).toBeVisible();
  });
});
