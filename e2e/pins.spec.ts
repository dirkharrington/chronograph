import type { Locator, Page } from '@playwright/test';
import { expect, isPhone, openApp, showRecents, startTimer, test, WINDOWS_UA } from './fixtures';

test.use({ userAgent: WINDOWS_UA }); // the Alt tests need a user agent with a free Alt+digit

// Ten words after tea make eleven timers, one more than the ten-card list holds, so the oldest unpinned card drops:
// alpha while tea is pinned, tea itself without the pin.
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
];
const UUID = (n: number) => `${String(10_000_000 + n)}-1e2f-4a3b-8c9d-0e1f2a3b4c5d`;

/** Stops the one running timer, if any: a start now adds a tile instead of replacing it (B16). */
async function stopRunning(page: Page): Promise<void> {
  const stop = page.getByRole('button', { name: 'Stop', exact: true });
  if ((await stop.count()) > 0) await stop.click();
}

const restartName = (cards: Locator) => cards.first().getByRole('button').first();

test.describe('pinned timers', () => {
  test('a pinned timer survives ten newer ones, reloads, and follows another tab', async ({
    page,
    context,
  }) => {
    await openApp(page);
    await startTimer(page, 'tea 4m');
    await showRecents(page);
    await page.getByRole('button', { name: 'Pin tea, 4 min' }).click();
    const unpin = page.getByRole('button', { name: 'Unpin tea, 4 min' });
    await expect(unpin).toBeFocused();
    for (const word of WORDS) {
      await stopRunning(page);
      await startTimer(page, `${word} 1m`);
    }
    await showRecents(page);
    const cards = page.getByTestId('recent-card');
    await expect(cards).toHaveCount(10);
    await expect(cards.first()).toHaveAttribute('data-pinned', 'true');
    await expect(unpin).toBeVisible();
    await expect(page.getByRole('button', { name: /^Restart alpha/ })).toHaveCount(0);

    await page.reload();
    await showRecents(page);
    await expect(cards.first().getByRole('button', { name: 'Unpin tea, 4 min' })).toBeVisible();

    // A second page in the same context sees a later unpin without a reload.
    const other = await context.newPage();
    await other.goto('./');
    if (isPhone(test.info().project.name)) await showRecents(other);
    await expect(other.getByRole('button', { name: 'Unpin tea, 4 min' })).toBeVisible();
    await page.getByRole('button', { name: 'Unpin tea, 4 min' }).click();
    await expect(page.getByRole('button', { name: 'Pin tea, 4 min' })).toBeFocused();
    await expect(other.getByRole('button', { name: 'Pin tea, 4 min' })).toBeVisible();
    await other.close();
  });

  test('without the pin the oldest card drops (positive control)', async ({ page }) => {
    await openApp(page);
    await startTimer(page, 'tea 4m');
    for (const word of WORDS) {
      await stopRunning(page);
      await startTimer(page, `${word} 1m`);
    }
    await showRecents(page);
    await expect(page.getByRole('button', { name: /^Restart tea/ })).toHaveCount(0);
  });

  test('Alt+1 restarts a pinned timer and the order is unchanged', async ({ page }, info) => {
    test.skip(isPhone(info.project.name), 'Alt+digit shortcuts are a desktop keyboard feature');
    await openApp(page);
    await startTimer(page, 'tea 4m');
    await stopRunning(page);
    await startTimer(page, 'nap 20m');
    await showRecents(page);
    await page.getByRole('button', { name: 'Pin tea, 4 min' }).click();
    await stopRunning(page);
    await startTimer(page, 'nap 20m');
    await stopRunning(page);
    await page.keyboard.press('Alt+Digit1');
    await expect(page.getByRole('heading', { level: 1, name: 'tea' })).toBeVisible();
    const cards = page.getByTestId('recent-card');
    await expect(restartName(cards)).toHaveAccessibleName('Restart tea 4 min');
    await expect(cards.nth(1).getByRole('button').first()).toHaveAccessibleName(
      'Restart nap 20 min',
    );
  });

  test('with all 10 pinned the hint shows and new timers are not listed; unpin shows the latest first', async ({
    page,
  }) => {
    const items = Array.from({ length: 10 }, (_, i) => ({
      id: UUID(i),
      label: `p${String(i)}`,
      durationSeconds: 60 + i,
    }));
    await openApp(page, { seed: { 'chronograph.pins': { version: 1, items } } });
    await showRecents(page);
    const cards = page.getByTestId('recent-card');
    await expect(cards).toHaveCount(10);
    const hint = page.getByText(
      "All 10 places are pinned, so new timers aren't listed. Unpin one to make room.",
    );
    await expect(hint).toBeVisible();
    await startTimer(page, 'fresh 5m');
    await expect(page.getByTestId('countdown-digits')).toHaveText('5:00');
    await showRecents(page);
    await expect(cards).toHaveCount(10);
    await expect(page.getByRole('button', { name: /^Restart fresh/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Unpin p9, 1 min 9 s' }).click();
    await expect(hint).toBeHidden();
    await expect(cards).toHaveCount(10);
    await expect(cards.nth(9)).toHaveAttribute('data-pinned', 'false');
    await expect(cards.nth(9).getByRole('button', { name: 'Pin p9, 1 min 9 s' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Restart fresh/ })).toHaveCount(0);
  });

  test('an older tab rewriting recents leaves the pins first', async ({ page }) => {
    const recent = (n: number, at: number) => ({
      id: UUID(100 + n),
      label: `r${String(n)}`,
      durationSeconds: 100 + n,
      lastUsedAtMs: at,
    });
    await openApp(page, {
      seed: {
        'chronograph.recents': { version: 1, items: [recent(0, 5), recent(1, 4)] },
        'chronograph.pins': {
          version: 1,
          items: [{ id: UUID(1), label: 'tea', durationSeconds: 240 }],
        },
      },
    });
    await showRecents(page);
    const cards = page.getByTestId('recent-card');
    await expect(cards).toHaveCount(3);
    await expect(page.getByRole('button', { name: /^Restart r0/ })).toBeVisible();
    // What a 1.12 tab does: write a 10-item recents list and leave pins alone.
    const items = Array.from({ length: 10 }, (_, i) => recent(10 + i, 1000 - i));
    await page.evaluate(
      `localStorage.setItem('chronograph.recents', ${JSON.stringify(JSON.stringify({ version: 1, items }))})`,
    );
    // localStorage changes in the same page raise no storage event, so a reload stands in for the other tab.
    await page.reload();
    await showRecents(page);
    await expect(cards).toHaveCount(10);
    await expect(cards.first()).toHaveAttribute('data-pinned', 'true');
    await expect(cards.first().getByRole('button', { name: 'Unpin tea, 4 min' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Restart r0/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Restart r10/ })).toBeVisible();
  });

  test('Pin and Delete are at least 44 px and a 40-character label does not scroll sideways', async ({
    page,
  }) => {
    const label = 'abcdefghij'.repeat(4);
    await openApp(page);
    await startTimer(page, `${label} 4m`);
    await showRecents(page);
    for (const name of [`Pin ${label}, 4 min`, `Delete ${label}, 4 min`]) {
      const box = await page.getByRole('button', { name }).boundingBox();
      expect(Math.round((box?.width ?? 0) * 100) / 100).toBeGreaterThanOrEqual(44);
      expect(Math.round((box?.height ?? 0) * 100) / 100).toBeGreaterThanOrEqual(44);
    }
    const overflow = await page.evaluate<number>(
      'document.documentElement.scrollWidth - document.documentElement.clientWidth',
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
