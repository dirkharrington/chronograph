import { expect, isPhone, openApp, showRecents, startTimer, test } from './fixtures';

const CLEAR = { name: 'Clear label tea' };

test.describe('clear a timer label', () => {
  test('clears, keeps the time, persists, syncs across tabs and leaves recents', async ({
    page,
  }) => {
    await openApp(page);
    await startTimer(page, 'tea 3m');
    const digits = page.getByTestId('countdown-digits');
    await expect(digits).toHaveText('3:00');
    await page.clock.runFor(30_000);
    await expect(digits).toHaveText('2:30');
    const second = await page.context().newPage();
    await second.goto('./');
    await expect(second.getByRole('heading', { level: 1, name: 'tea' })).toBeVisible();

    await page.getByRole('button', CLEAR).click();
    await expect(page.locator('#timer-label')).toHaveText('Timer');
    await expect(digits).toHaveText('2:30');
    await expect(page.getByTestId('live-announcer')).toHaveText('Label cleared');
    await expect(page.locator('section[aria-labelledby="timer-label"]')).toBeFocused();
    await expect(page).toHaveTitle('2:30 · Chronograph');
    await expect(page.getByRole('button', { name: /^Clear label/ })).toHaveCount(0);
    await expect(second.locator('#timer-label')).toHaveText('Timer');
    await second.close();

    await showRecents(page);
    const first = page.getByTestId('recent-card').first();
    await expect(first.getByRole('button', { name: /^Restart tea,? 3 min$/ })).toBeVisible();
    await startTimer(page, 'tea 4m');
    await showRecents(page);
    await expect(
      page
        .getByTestId('recent-card')
        .first()
        .getByRole('button', { name: /^Restart tea,? 4 min$/ }),
    ).toBeVisible();
  });

  test('survives a reload', async ({ page }) => {
    await openApp(page);
    await startTimer(page, 'tea 3m');
    await page.clock.runFor(30_000);
    await page.getByRole('button', CLEAR).click();
    await page.reload();
    await expect(page.locator('#timer-label')).toHaveText('Timer');
    await expect(page.getByTestId('countdown-digits')).toHaveText(/^2:[23]\d$/);
    await expect(page.getByRole('button', { name: /^Clear label/ })).toHaveCount(0);
  });

  test('paused: the badge and Resume remain', async ({ page }) => {
    await openApp(page);
    await startTimer(page, 'tea 3m');
    await page.getByRole('button', { name: 'Pause' }).click();
    await page.getByRole('button', CLEAR).click();
    await expect(page.getByTestId('paused-badge')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
  });

  test('a cleared timer rings with no label', async ({ page }) => {
    await openApp(page);
    await startTimer(page, 'tea 1m');
    await page.getByRole('button', CLEAR).click();
    await page.clock.runFor(60_000);
    const alert = page.getByTestId('times-up');
    await expect(alert).toBeVisible();
    await expect(alert).not.toContainText('tea');
    await expect(page).toHaveTitle("Time's up");
  });

  test('44 px target, and a long label does not scroll sideways', async ({ page }, testInfo) => {
    await openApp(page);
    await startTimer(page, `${'a'.repeat(40)} 3m`);
    const box = await page.getByRole('button', { name: /^Clear label a+$/ }).boundingBox();
    expect(Math.round((box?.width ?? 0) * 100) / 100).toBeGreaterThanOrEqual(44);
    expect(Math.round((box?.height ?? 0) * 100) / 100).toBeGreaterThanOrEqual(44);
    // An icon button is square: the text buttons' side padding would widen it.
    expect(box?.width ?? 0).toBeCloseTo(box?.height ?? -1, 1);
    if (isPhone(testInfo.project.name)) {
      const overflow = await page.evaluate(
        'document.documentElement.scrollWidth - document.documentElement.clientWidth',
      );
      expect(overflow).toBeLessThanOrEqual(0);
    }
  });
});
