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

  for (const theme of ['Light', 'Dark'] as const) {
    test(`focus view running (${theme})`, async ({ page }) => {
      await openApp(page);
      await page.getByRole('button', { name: 'Settings' }).click();
      await page.getByRole('radio', { name: theme, exact: true }).check();
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme.toLowerCase());
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog', { name: 'Settings' })).toBeHidden();
      await startTimer(page, 'tea 4m');
      await page.getByRole('button', { name: 'Focus view' }).click();
      await expect(page.getByRole('button', { name: 'Leave focus view' })).toBeVisible();
      // Focus view shows at once but fullscreen is granted a moment later and resizes the viewport; scan only after
      // it has settled (focus-view.spec.ts polls the same), so axe never runs against a page that is still resizing.
      await expect
        .poll(() =>
          page.evaluate<boolean>('document.fullscreenElement === document.documentElement'),
        )
        .toBe(true);
      await expectNoAxeViolations(page);
    });
  }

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

  for (const theme of ['Light', 'Dark'] as const) {
    test(`settings with Keyboard shortcuts open (${theme})`, async ({ page }) => {
      await openApp(page);
      await page.getByRole('button', { name: 'Settings' }).click();
      const dialog = page.getByRole('dialog', { name: 'Settings' });
      await dialog.getByRole('radio', { name: theme, exact: true }).check();
      await dialog.getByText('Keyboard shortcuts').click();
      await expect(dialog.getByTestId('keyboard-shortcuts')).toHaveAttribute('open', '');
      await expectNoAxeViolations(page);
    });
  }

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

  for (const theme of ['Light', 'Dark'] as const) {
    test(`recents with Rename buttons, and the open Rename dialog with an error (${theme})`, async ({
      page,
    }) => {
      await openApp(page);
      await startTimer(page, 'tea 4m');
      await page.getByRole('button', { name: 'Settings' }).click();
      await page.getByRole('radio', { name: theme, exact: true }).check();
      await page.keyboard.press('Escape');
      await showRecents(page);
      await expect(page.getByRole('button', { name: 'Rename tea, 4 min' })).toBeVisible();
      await expectNoAxeViolations(page);
      await page.getByRole('button', { name: 'Rename tea, 4 min' }).click();
      const dialog = page.getByRole('dialog', { name: 'Rename timer' });
      await dialog.getByRole('textbox', { name: 'Name' }).fill('a'.repeat(41));
      await dialog.getByRole('textbox', { name: 'Name' }).press('Enter');
      await expect(dialog.getByRole('textbox', { name: 'Name' })).toHaveAttribute(
        'aria-invalid',
        'true',
      );
      await expect(dialog.locator('#rename-hint')).toHaveText('Name up to 40 characters');
      await expectNoAxeViolations(page);
    });
  }

  for (const theme of ['Light', 'Dark'] as const) {
    test(`recents with the Clear button, and the open Clear dialog (${theme})`, async ({
      page,
      browserName,
    }) => {
      await openApp(page);
      await startTimer(page, 'tea 4m');
      await page.getByRole('button', { name: 'Settings' }).click();
      await page.getByRole('radio', { name: theme, exact: true }).check();
      await page.keyboard.press('Escape');
      await showRecents(page);
      await expect(page.getByRole('button', { name: 'Clear recent timers' })).toBeVisible();
      await expectNoAxeViolations(page);
      await page.getByRole('button', { name: 'Clear recent timers' }).click();
      await expect(page.getByRole('alertdialog', { name: 'Clear recent timers?' })).toBeVisible();
      // Playwright's Firefox crashes the page ("Page crashed") when axe's aria-dialog-name rule names this
      // alertdialog from its <h2> (narrowed down in CI, December 2026; the Rename dialog and the ringing alert do not
      // trigger it). That is a browser crash, not a finding, so Firefox skips that one rule here. Chromium and WebKit
      // still run every rule, aria-dialog-name included, on the open dialog.
      await expectNoAxeViolations(page, browserName === 'firefox' ? ['aria-dialog-name'] : []);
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

  for (const theme of ['Light', 'Dark'] as const) {
    test(`settings with the Presets editor in a row-edit state (${theme})`, async ({ page }) => {
      await openApp(page);
      await page.getByRole('button', { name: 'Settings' }).click();
      const dialog = page.getByRole('dialog', { name: 'Settings' });
      await dialog.getByRole('radio', { name: theme, exact: true }).check();
      const input = dialog.getByRole('textbox', { name: 'New preset' });
      await input.fill('tea 4m');
      await input.press('Enter');
      await dialog.getByRole('button', { name: 'Edit tea, 4 min' }).click();
      await expect(dialog.getByRole('textbox', { name: 'Edit tea, 4 min' })).toBeFocused();
      await expectNoAxeViolations(page);
    });
  }

  test('chips with a custom preset, in the dark theme', async ({ page }) => {
    await openApp(page, {
      seed: {
        'chronograph.settings': {
          version: 1,
          soundId: 'chime',
          volume: 70,
          backgroundId: 'plain',
          theme: 'dark',
          notificationsEnabled: false,
        },
        'chronograph.presets': {
          version: 1,
          items: [
            { id: '20000000-1e2f-4a3b-8c9d-0e1f2a3b4c5d', label: 'tea', durationSeconds: 240 },
          ],
        },
      },
    });
    await expect(page.getByRole('button', { name: 'tea \u00B7 4 min' })).toBeVisible();
    await expectNoAxeViolations(page);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`running with the Sound check notice (${theme})`, async ({ page }) => {
      await openApp(page, {
        seed: {
          'chronograph.settings': {
            version: 1,
            soundId: 'chime',
            volume: 0,
            backgroundId: 'plain',
            theme,
            notificationsEnabled: false,
          },
        },
      });
      await startTimer(page, 'tea 4m');
      await page.clock.runFor(1000);
      await expect(page.getByTestId('sound-check-notice')).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }

  // B16k: several timers. Seeded theme, so the page is in it from the first paint.
  const themed = (theme: 'light' | 'dark') => ({
    'chronograph.settings': {
      version: 1,
      soundId: 'chime',
      volume: 70,
      backgroundId: 'plain',
      theme,
      notificationsEnabled: false,
    },
  });

  for (const theme of ['light', 'dark'] as const) {
    for (const specs of [
      ['tea 4m', 'rice 2m'],
      ['tea 4m', 'rice 2m', 'egg 6m', 'soup 5m'],
    ] as const) {
      test(`${String(specs.length)} timers running (${theme})`, async ({ page }) => {
        await openApp(page, { seed: themed(theme) });
        for (const spec of specs) await startTimer(page, spec);
        await expect(page.locator('section[data-timer-id]')).toHaveCount(specs.length);
        await expect(page.locator('h1#timers-heading')).toHaveText(
          `${String(specs.length)} timers`,
        );
        await expectNoAxeViolations(page);
      });
    }

    test(`the alert with two rows (${theme})`, async ({ page }) => {
      await openApp(page, { seed: themed(theme) });
      await startTimer(page, 'tea 1m');
      await startTimer(page, 'rice 2m');
      await page.clock.runFor(120_000);
      await expect(page.getByTestId('times-up-row')).toHaveCount(2);
      await expectNoAxeViolations(page);
    });
  }
});
