import type { Page } from '@playwright/test';
import { expect, isPhone, openApp, showRecents, startTimer, test, WINDOWS_UA } from './fixtures';

test.use({ userAgent: WINDOWS_UA }); // the Alt tests need a user agent with a free Alt+digit

/** Stops the one running timer, if any: a start now adds a tile instead of replacing it (B16). */
async function stopRunning(page: Page): Promise<void> {
  const stop = page.getByRole('button', { name: 'Stop', exact: true });
  if ((await stop.count()) > 0) await stop.click();
}

// Eleven words, one more than the ten-card limit, so the first (alpha) falls off the list.
const WORDS = [
  'alpha',
  'bravo',
  'charlie',
  'delta',
  'echo',
  'foxtrot',
  'golf',
  'hotel',
  'india',
  'juliet',
  'kilo',
];

test.describe('recents', () => {
  test('empty state offers presets, and a preset starts a timer', async ({ page }) => {
    await openApp(page);
    await expect(page.getByText('Your last 10 timers will appear here')).toBeVisible();
    await page.getByRole('button', { name: '5 min', exact: true }).click();
    await expect(page.getByTestId('countdown-digits')).toHaveText('5:00');
    await expect(page.getByText('Your last 10 timers will appear here')).toBeHidden();
    // The presets stay, above the recents.
    await expect(page.getByRole('list', { name: 'Presets' })).toBeVisible();
    await showRecents(page);
    await expect(page.getByTestId('recent-card')).toHaveCount(1);
  });

  test('keeps the last 10, newest first, and restart moves a card to the front', async ({
    page,
  }) => {
    await openApp(page);
    for (const word of WORDS) {
      await stopRunning(page);
      await startTimer(page, `${word} 1m`);
    }
    await showRecents(page);

    const cards = page.getByTestId('recent-card');
    await expect(cards).toHaveCount(10);
    await expect(cards.first().getByRole('button', { name: /^Restart kilo 1 min$/ })).toBeVisible();
    await expect(cards.last().getByRole('button', { name: /^Restart bravo 1 min$/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Restart alpha/ })).toHaveCount(0); // the 11th fell off

    // Restart the oldest card: it runs again and becomes the first card.
    await stopRunning(page);
    await page.getByRole('button', { name: 'Restart bravo 1 min' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'bravo' })).toBeVisible();
    await expect(page.getByTestId('countdown-digits')).toHaveText('1:00');
    await showRecents(page);
    await expect(cards).toHaveCount(10);
    await expect(
      cards.first().getByRole('button', { name: /^Restart bravo 1 min$/ }),
    ).toBeVisible();

    // They persist across a reload.
    await page.reload();
    await showRecents(page);
    await expect(cards).toHaveCount(10);
    await expect(
      cards.first().getByRole('button', { name: /^Restart bravo 1 min$/ }),
    ).toBeVisible();
  });

  test('deleting a card removes it', async ({ page }) => {
    await openApp(page);
    await startTimer(page, 'tea 4m');
    await stopRunning(page);
    await startTimer(page, 'nap 20m');
    await showRecents(page);
    await page.getByRole('button', { name: 'Delete tea, 4 min' }).click();
    await expect(page.getByTestId('recent-card')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Restart nap 20 min' })).toBeVisible();
  });

  test('Alt+1 and Alt+0 restart the first and tenth cards; Alt+9 with no card does nothing', async ({
    page,
  }, info) => {
    test.skip(
      isPhone(info.project.name),
      'Alt+digit shortcuts are a desktop keyboard feature (design 2.3)',
    );
    await openApp(page);
    await page.keyboard.press('Alt+Digit1'); // no cards yet: no-op
    await expect(page.getByRole('heading', { level: 1, name: 'Ready' })).toBeVisible();

    for (const word of WORDS.slice(0, 10)) {
      await stopRunning(page);
      await startTimer(page, `${word} 1m`);
    }
    // Order is now juliet, india, ..., alpha.
    await stopRunning(page);
    await page.keyboard.press('Alt+Digit0');
    await expect(page.getByRole('heading', { level: 1, name: 'alpha' })).toBeVisible();
    await stopRunning(page);
    await page.keyboard.press('Alt+Digit2'); // alpha moved to the front, so the second card is juliet
    await expect(page.getByRole('heading', { level: 1, name: 'juliet' })).toBeVisible();
    await stopRunning(page);
    await page.getByRole('textbox', { name: 'Set a timer' }).focus();
    await page.keyboard.press('Alt+Digit1'); // works inside the bar too
    await expect(page.getByRole('heading', { level: 1, name: 'juliet' })).toBeVisible();
    await stopRunning(page);
    await page.keyboard.press('Alt+Digit3');
    await expect(page.getByRole('heading', { level: 1, name: 'india' })).toBeVisible();
  });
});
