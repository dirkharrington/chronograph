import { expect, isPhone, openApp, showRecents, startTimer, test } from './fixtures';

const MINUS = '−1 min';

test.describe('adjust a running timer', () => {
  test('+1 min adds a minute, announces it, and survives a reload', async ({ page }) => {
    await openApp(page);
    await startTimer(page, 'tea 3m');
    const digits = page.getByTestId('countdown-digits');
    const bar = page.getByRole('progressbar', { name: 'Elapsed' });
    await page.clock.runFor(60_000);
    await expect(digits).toHaveText('2:00');
    const before = await bar.getAttribute('aria-valuenow');

    await page.getByRole('button', { name: '+1 min' }).click();
    await expect(digits).toHaveText('3:00');
    await expect(page.getByTestId('live-announcer')).toHaveText('Added 1 minute');
    const after = await bar.getAttribute('aria-valuenow');
    expect(after).not.toBe(before);

    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'tea' })).toBeVisible();
    await expect(digits).toHaveText(/^(3:00|2:5\d)$/);
    await expect(bar).toHaveAttribute('aria-valuenow', after ?? '');
  });

  test('a second page in the same context shows the adjusted digits without a reload', async ({
    page,
  }) => {
    await openApp(page);
    await startTimer(page, 'tea 3m');
    const second = await page.context().newPage();
    await second.goto('./');
    await expect(second.getByTestId('countdown-digits')).toHaveText('3:00');
    await page.getByRole('button', { name: '+1 min' }).click();
    await expect(second.getByTestId('countdown-digits')).toHaveText('4:00');
    await second.close();
  });

  test('-1 min is aria-disabled at 1:00, and at 1:30 it gives 0:30', async ({ page }) => {
    await openApp(page);
    await startTimer(page, 'tea 3m');
    const digits = page.getByTestId('countdown-digits');
    const minus = page.getByRole('button', { name: MINUS });
    await page.clock.runFor(90_000);
    await expect(digits).toHaveText('1:30');
    await expect(minus).not.toHaveAttribute('aria-disabled', 'true');
    await minus.click();
    await expect(digits).toHaveText('0:30');
    await expect(page.getByTestId('live-announcer')).toHaveText('Removed 1 minute');
    await expect(minus).toHaveAttribute('aria-disabled', 'true');
    await minus.click({ force: true }); // Playwright treats aria-disabled as not enabled
    await expect(digits).toHaveText('0:30');
    await expect(page.getByTestId('live-announcer')).toHaveText('Removed 1 minute');
  });

  test('the recents card keeps the original duration', async ({ page }) => {
    await openApp(page);
    await startTimer(page, 'tea 3m');
    await page.getByRole('button', { name: '+1 min' }).click();
    await showRecents(page);
    const first = page.getByTestId('recent-card').first();
    await expect(first.getByRole('button', { name: /^Restart tea,? 3 min$/ })).toBeVisible();
    // Positive control: starting another timer does change the first card.
    await startTimer(page, 'tea 4m');
    await showRecents(page);
    await expect(
      page
        .getByTestId('recent-card')
        .first()
        .getByRole('button', { name: /^Restart tea,? 4 min$/ }),
    ).toBeVisible();
  });

  test('buttons are at least 44 x 44 px and the page does not scroll sideways', async ({
    page,
  }, testInfo) => {
    await openApp(page);
    await startTimer(page, 'tea 3m');
    for (const name of [MINUS, '+1 min']) {
      const box = await page.getByRole('button', { name }).boundingBox();
      expect(Math.round((box?.width ?? 0) * 100) / 100).toBeGreaterThanOrEqual(44);
      expect(Math.round((box?.height ?? 0) * 100) / 100).toBeGreaterThanOrEqual(44);
    }
    if (isPhone(testInfo.project.name)) {
      const overflow = await page.evaluate(
        'document.documentElement.scrollWidth - document.documentElement.clientWidth',
      );
      expect(overflow).toBeLessThanOrEqual(0);
    }
  });
});
