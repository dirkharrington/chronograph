import type { Page } from '@playwright/test';
import { expect, openApp, showRecents, startTimer, test, WINDOWS_UA } from './fixtures';

test.use({ userAgent: WINDOWS_UA }); // item 8 uses Alt+Shift, which works everywhere; the UA keeps the rest steady

const UUID = (n: number) => `${String(10_000_000 + n)}-1e2f-4a3b-8c9d-0e1f2a3b4c5d`;
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Rename timer' });
const field = (page: Page) => dialog(page).getByRole('textbox', { name: 'Name' });
const storedRecents = (page: Page) =>
  page.evaluate<string | null>("localStorage.getItem('chronograph.recents')");

async function rename(page: Page, from: string, to: string) {
  await page.getByRole('button', { name: `Rename ${from}` }).click();
  await field(page).fill(to);
  await field(page).press('Enter');
}

const box100 = async (page: Page, name: string | RegExp) => {
  const box = await page.getByRole('button', { name }).boundingBox();
  return {
    width: Math.round((box?.width ?? 0) * 100) / 100,
    height: Math.round((box?.height ?? 0) * 100) / 100,
  };
};

test.describe('rename a recent timer', () => {
  test('fixes a typo in place, keeps its place, announces, and survives a reload and a second tab', async ({
    page,
    context,
  }) => {
    await openApp(page);
    await startTimer(page, 'tae 4m');
    await startTimer(page, 'coffee 3m');
    await showRecents(page);
    const before = await storedRecents(page);
    await rename(page, 'tae, 4 min', 'tea');
    await expect(dialog(page)).toHaveCount(0);
    const cards = page.getByTestId('recent-card');
    await expect(cards.nth(1).getByRole('button', { name: 'Restart tea, 4 min' })).toHaveCount(0);
    await expect(cards.nth(1)).toContainText('tea');
    await expect(page.getByRole('button', { name: 'Rename tea, 4 min' })).toBeFocused();
    await expect(page.getByTestId('live-announcer')).toHaveText('Renamed to tea, 4 min');
    expect(await storedRecents(page)).not.toBe(before);

    // (9) every lastUsedAtMs and the order survive
    const parse = (raw: string | null) =>
      (JSON.parse(raw ?? '{}') as { items: { id: string; lastUsedAtMs: number }[] }).items.map(
        (i) => [i.id, i.lastUsedAtMs],
      );
    expect(parse(await storedRecents(page))).toEqual(parse(before));

    // (2) reload, and a second page in the same context
    await page.reload();
    await showRecents(page);
    await expect(cards.nth(1)).toContainText('tea');
    const other = await context.newPage();
    await other.goto('./');
    await showRecents(other);
    await expect(other.getByRole('button', { name: 'Rename tea, 4 min' })).toBeVisible();
    await rename(page, 'tea, 4 min', 'tee');
    await expect(other.getByRole('button', { name: 'Rename tee, 4 min' })).toBeVisible();
    await other.close();
  });

  test('leaves the running timer alone (positive control: the card changes)', async ({ page }) => {
    await openApp(page);
    await startTimer(page, 'tae 4m');
    const title = await page.title();
    await showRecents(page);
    await rename(page, 'tae, 4 min', 'tea');
    await expect(page.getByRole('button', { name: 'Rename tea, 4 min' })).toBeVisible();
    await expect(page.locator('#timer-label')).toHaveText('tae');
    expect(await page.title()).toBe(title);
  });

  test('merges on a collision, with a hint before Save', async ({ page }) => {
    await openApp(page);
    await startTimer(page, 'tae 4m');
    await startTimer(page, 'tea 4m');
    await showRecents(page);
    const cards = page.getByTestId('recent-card');
    await expect(cards).toHaveCount(2);
    await page.getByRole('button', { name: 'Rename tae, 4 min' }).click();
    await field(page).fill('Tea');
    await expect(page.locator('#rename-hint')).toHaveText(
      'Matches another card, tea · 4 min. Saving merges them.',
    );
    await field(page).press('Enter');
    await expect(cards).toHaveCount(1);
    await expect(page.getByTestId('live-announcer')).toHaveText('Merged with tea, 4 min');
    await expect(page.getByRole('button', { name: 'Rename tea, 4 min' })).toBeFocused();
  });

  test('a pinned card keeps its place and stays pinned', async ({ page }) => {
    await openApp(page);
    await startTimer(page, 'tae 4m');
    await startTimer(page, 'nap 20m');
    await showRecents(page);
    await page.getByRole('button', { name: 'Pin tae, 4 min' }).click();
    await rename(page, 'tae, 4 min', 'tea');
    const cards = page.getByTestId('recent-card');
    await expect(cards.first()).toHaveAttribute('data-pinned', 'true');
    await expect(cards.first().getByRole('button', { name: 'Unpin tea, 4 min' })).toBeVisible();
  });

  test('a blank name saves a card with no name', async ({ page }) => {
    await openApp(page);
    await startTimer(page, 'tea 4m');
    await showRecents(page);
    await rename(page, 'tea, 4 min', '');
    await expect(page.getByRole('button', { name: 'Restart 4 min' })).toBeVisible();
    await expect(page.getByTestId('live-announcer')).toHaveText('Renamed to 4 min');
  });

  test('Esc changes nothing and returns focus (positive control: Save changes it)', async ({
    page,
  }) => {
    await openApp(page);
    await startTimer(page, 'tae 4m');
    await showRecents(page);
    const before = await storedRecents(page);
    await page.getByRole('button', { name: 'Rename tae, 4 min' }).click();
    await field(page).fill('tea');
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    expect(await storedRecents(page)).toBe(before);
    await expect(page.getByRole('button', { name: 'Rename tae, 4 min' })).toBeFocused();
    await rename(page, 'tae, 4 min', 'tea');
    await expect(page.getByRole('button', { name: 'Rename tea, 4 min' })).toBeVisible();
    expect(await storedRecents(page)).not.toBe(before);
  });

  test('no shortcut starts a timer while the dialog is open (positive control: after closing)', async ({
    page,
  }) => {
    await openApp(page, {
      seed: {
        'chronograph.recents': {
          version: 1,
          items: [{ id: UUID(1), label: 'tea', durationSeconds: 240, lastUsedAtMs: 5 }],
        },
      },
    });
    await showRecents(page);
    await page.getByRole('button', { name: 'Rename tea, 4 min' }).click();
    await expect(field(page)).toBeFocused();
    await page.keyboard.press('Alt+Shift+Digit1');
    await expect(page.getByRole('button', { name: 'Pause' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    await page.keyboard.press('Alt+Shift+Digit1');
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  });

  test('targets are at least 44 px and nothing scrolls sideways with a 40-character name', async ({
    page,
  }) => {
    const label = 'abcdefghij'.repeat(4);
    await openApp(page);
    await startTimer(page, `${label} 4m`);
    await showRecents(page);
    for (const name of [
      `Rename ${label}, 4 min`,
      `Pin ${label}, 4 min`,
      `Delete ${label}, 4 min`,
    ]) {
      const { width, height } = await box100(page, name);
      expect(width).toBeGreaterThanOrEqual(44);
      expect(height).toBeGreaterThanOrEqual(44);
    }
    const overflow = () =>
      page.evaluate<number>(
        'document.documentElement.scrollWidth - document.documentElement.clientWidth',
      );
    expect(await overflow()).toBeLessThanOrEqual(0);
    await page.getByRole('button', { name: `Rename ${label}, 4 min` }).click();
    for (const name of ['Save', 'Cancel']) {
      const { width, height } = await box100(page, name);
      expect(width).toBeGreaterThanOrEqual(44);
      expect(height).toBeGreaterThanOrEqual(44);
    }
    await expect(field(page)).toHaveValue(label);
    expect(await overflow()).toBeLessThanOrEqual(0);
    const shot = test.info().project.name === 'phone' ? 'phone' : 'desktop';
    await page.screenshot({
      path: `/private/tmp/claude-502/s/605663917683/scratchpad/b10-rename-${shot}.png`,
    });
  });
});
