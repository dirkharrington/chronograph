import {
  activeRunning,
  expect,
  expectNoAxeViolations,
  openApp,
  showRecents,
  startTimer,
  test,
} from './fixtures';

// Reduced motion keeps axe from sampling the ring pulse or a cross-fade mid-animation.
test.use({ reducedMotion: 'reduce' });

test.describe('axe in each state', () => {
  test('idle', async ({ page }) => {
    await openApp(page);
    await expectNoAxeViolations(page);
  });

  test('running', async ({ page }) => {
    await openApp(page);
    await startTimer(page, 'tea 4m');
    await expect(page.getByTestId('countdown-digits')).toHaveText('4:00');
    await expect(page.getByRole('group', { name: 'Adjust time' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Clear label tea' })).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('paused', async ({ page }) => {
    await openApp(page);
    await startTimer(page, 'tea 4m');
    await page.getByRole('button', { name: 'Pause' }).click();
    await expect(page.getByTestId('paused-badge')).toBeVisible();
    await expect(page.getByRole('group', { name: 'Adjust time' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Clear label tea' })).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('paused in the dark theme', async ({ page }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('radio', { name: 'Dark' }).check();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.keyboard.press('Escape');
    await startTimer(page, 'tea 4m');
    await page.getByRole('button', { name: 'Pause' }).click();
    await expect(page.getByRole('group', { name: 'Adjust time' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Clear label tea' })).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('ringing', async ({ page }) => {
    await openApp(page);
    await startTimer(page, 'tea 1m');
    await page.clock.runFor(60_000);
    await expect(page.getByTestId('times-up')).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('ringing late, with "Ended at"', async ({ page }) => {
    await openApp(page, { seed: activeRunning('tea', 240, -300_000) });
    await expect(page.getByText('Ended at 13:56')).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('missed', async ({ page }) => {
    await openApp(page, { seed: activeRunning('tea', 240, -7_200_000) });
    await expect(page.getByTestId('missed-note')).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('settings open', async ({ page }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('settings open in the dark theme, then the page in the dark theme', async ({ page }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('radio', { name: 'Dark' }).check();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expectNoAxeViolations(page);
    await page.keyboard.press('Escape');
    await startTimer(page, 'tea 4m');
    await expectNoAxeViolations(page);
  });

  test('running with Drain down, light and dark, and the Progress bar group in an open-Settings scan', async ({
    page,
  }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Settings' }).click();
    const group = page.getByRole('group', { name: 'Progress bar' });
    await group.getByRole('radio', { name: 'Drain down' }).check();
    await expect(group).toBeVisible();
    await expectNoAxeViolations(page);
    await page.keyboard.press('Escape');
    await startTimer(page, 'tea 4m');
    await expect(page.getByRole('progressbar', { name: 'Remaining' })).toBeVisible();
    await expectNoAxeViolations(page);
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('radio', { name: 'Dark' }).check();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('progressbar', { name: 'Remaining' })).toBeVisible();
    await expectNoAxeViolations(page);
  });

  for (const theme of ['Light', 'Dark'] as const) {
    test(`settings open with Rotate checked and Change every visible (${theme})`, async ({
      page,
    }) => {
      await openApp(page);
      await page.getByRole('button', { name: 'Settings' }).click();
      const dialog = page.getByRole('dialog', { name: 'Settings' });
      await dialog.getByRole('radio', { name: theme, exact: true }).check();
      await dialog.getByRole('radio', { name: 'Rotate' }).check();
      await expect(dialog.getByRole('radio', { name: 'Rotate' })).toBeChecked();
      await expect(dialog.getByRole('group', { name: 'Change every' })).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }

  test('recents (grid on desktop, open sheet on the phone)', async ({ page }) => {
    await openApp(page);
    await startTimer(page, 'tea 4m');
    await startTimer(page, 'nap 20m');
    await showRecents(page);
    await expect(page.getByTestId('recent-card')).toHaveCount(2);
    await expect(page.getByTestId('recent-card').first()).toBeVisible();
    await expectNoAxeViolations(page);
  });

  for (const theme of ['Light', 'Dark'] as const) {
    test(`recents with a pinned card (${theme})`, async ({ page }) => {
      await openApp(page);
      await startTimer(page, 'tea 4m');
      await startTimer(page, 'nap 20m');
      await page.getByRole('button', { name: 'Settings' }).click();
      await page.getByRole('radio', { name: theme, exact: true }).check();
      await page.keyboard.press('Escape');
      await showRecents(page);
      await page.getByRole('button', { name: 'Pin tea, 4 min' }).click();
      await expect(page.getByRole('button', { name: 'Unpin tea, 4 min' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Pin nap, 20 min' })).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }

  test('recents empty (preset chips)', async ({ page }) => {
    await openApp(page);
    await expect(page.getByRole('button', { name: '25 min' })).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('presets stay visible with recents present, in the dark theme', async ({ page }) => {
    await openApp(page);
    await startTimer(page, 'tea 4m');
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('radio', { name: 'Dark' }).check();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: '25 min' })).toBeVisible();
    await expectNoAxeViolations(page);
  });
});
