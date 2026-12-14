import type { Locator, Page } from '@playwright/test';
import { expect, openApp, showRecents, startTimer, test } from './fixtures';

const chips = (page: Page) => page.getByRole('list', { name: 'Presets' }).getByRole('button');
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Settings' });
const FIVE = ['1 min', '3 min', '5 min', '10 min', '25 min'];

async function openSettings(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Settings' }).click();
  const d = dialog(page);
  await expect(d).toBeVisible();
  return d;
}

async function addPreset(d: Locator, text: string): Promise<void> {
  const input = d.getByRole('textbox', { name: 'New preset' });
  await input.fill(text);
  await input.press('Enter');
  await expect(input).toHaveValue('');
}

async function closeSettings(page: Page): Promise<void> {
  await dialog(page).getByRole('button', { name: 'Close' }).click();
  await expect(dialog(page)).toBeHidden();
}

const size = async (locator: Locator) => {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  return {
    width: Math.round((box?.width ?? 0) * 100) / 100,
    height: Math.round((box?.height ?? 0) * 100) / 100,
  };
};

test.describe('editable presets', () => {
  test('add, remove and edit presets, start one, reload, follow another tab, remove all, restore', async ({
    page,
    context,
  }) => {
    await openApp(page);
    await expect(chips(page)).toHaveText(FIVE);

    const d = await openSettings(page);
    await addPreset(d, 'tea 4m');
    await d.getByRole('button', { name: 'Remove 1 min' }).click();
    await d.getByRole('button', { name: 'Edit 25 min' }).click();
    const field = d.getByRole('textbox', { name: 'Edit 25 min' });
    await expect(field).toBeFocused();
    await field.fill('focus 50m');
    await field.press('Enter');
    await expect(d.getByRole('button', { name: 'Edit focus, 50 min' })).toBeFocused();
    await closeSettings(page);
    await expect(chips(page)).toHaveText([
      '3 min',
      '5 min',
      '10 min',
      'focus · 50 min',
      'tea · 4 min',
    ]);

    await page.getByRole('button', { name: 'tea · 4 min' }).click();
    await expect(page.locator('#timer-label')).toHaveText('tea');
    await expect(page.getByTestId('countdown-digits')).toHaveText('4:00');
    await expect(page.getByRole('region', { name: 'tea' })).toBeFocused();
    await showRecents(page);
    await expect(page.getByRole('button', { name: /^Restart tea/ })).toBeVisible();

    await page.reload();
    await expect(chips(page)).toHaveText([
      '3 min',
      '5 min',
      '10 min',
      'focus · 50 min',
      'tea · 4 min',
    ]);

    // A second page in the same context shows a later change without a reload.
    const other = await context.newPage();
    await other.goto('./');
    await expect(chips(other)).toHaveCount(5);
    const d2 = await openSettings(page);
    await d2.getByRole('button', { name: 'Remove 3 min' }).click();
    await expect(chips(other)).toHaveText(['5 min', '10 min', 'focus · 50 min', 'tea · 4 min']);
    await other.close();

    // Remove all: no Presets list; Restore brings the five back.
    for (const name of ['5 min', '10 min', 'focus, 50 min', 'tea, 4 min'])
      await d2.getByRole('button', { name: `Remove ${name}` }).click();
    await expect(d2.getByRole('textbox', { name: 'New preset' })).toBeFocused();
    await closeSettings(page);
    await expect(page.getByRole('list', { name: 'Presets' })).toHaveCount(0);
    const d3 = await openSettings(page);
    await d3.getByRole('button', { name: 'Restore default presets' }).click();
    await expect(d3.getByRole('textbox', { name: 'New preset' })).toBeFocused();
    await expect(d3.getByRole('button', { name: 'Restore default presets' })).toHaveCount(0);
    await closeSettings(page);
    await expect(chips(page)).toHaveText(FIVE);
  });

  test('Esc in the edit field cancels the edit and leaves Settings open', async ({ page }) => {
    await openApp(page);
    const d = await openSettings(page);
    await d.getByRole('button', { name: 'Edit 3 min' }).click();
    await d.getByRole('textbox', { name: 'Edit 3 min' }).press('Escape');
    await expect(d).toBeVisible();
    await expect(d.getByRole('button', { name: 'Edit 3 min' })).toBeFocused();
    // Positive control: Esc anywhere else closes the dialog.
    await page.keyboard.press('Escape');
    await expect(d).toBeHidden();
  });

  test('older tabs: writing settings and recents leaves the stored presets untouched', async ({
    page,
    context,
  }) => {
    const presets = JSON.stringify({
      version: 1,
      items: [{ id: '20000000-1e2f-4a3b-8c9d-0e1f2a3b4c5d', label: 'tea', durationSeconds: 240 }],
    });
    await openApp(page, { seed: { 'chronograph.presets': JSON.parse(presets) as unknown } });
    await expect(chips(page)).toHaveText(['tea · 4 min']);
    const before = await page.evaluate<string | null>(
      "localStorage.getItem('chronograph.presets')",
    );
    expect(before).toBe(presets);

    const old = await context.newPage();
    await old.goto('./');
    await old.evaluate(`(() => {
      localStorage.setItem('chronograph.settings', JSON.stringify({ version: 1, soundId: 'chime', volume: 70, backgroundId: 'plain', theme: 'dark', notificationsEnabled: false }));
      localStorage.setItem('chronograph.recents', JSON.stringify({ version: 1, items: [] }));
    })()`);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await page.evaluate<string | null>("localStorage.getItem('chronograph.presets')")).toBe(
      presets,
    );
    await expect(chips(page)).toHaveText(['tea · 4 min']);
    await old.close();
  });

  test('Reset is not needed for a fresh start: the built-in chips start a timer', async ({
    page,
  }) => {
    await openApp(page);
    await page.getByRole('button', { name: '5 min', exact: true }).click();
    await expect(page.getByTestId('countdown-digits')).toHaveText('5:00');
    await startTimer(page, 'tea 4m');
    await expect(chips(page)).toHaveText(FIVE);
  });

  test('chips, Edit, Remove and Add are at least 44 px; a 40-character label does not scroll sideways', async ({
    page,
  }) => {
    const label = 'abcdefghij'.repeat(4);
    await openApp(page);
    const d = await openSettings(page);
    await addPreset(d, `${label} 4m`);
    for (const name of [`Edit ${label}, 4 min`, `Remove ${label}, 4 min`, 'Add preset']) {
      const box = await size(d.getByRole('button', { name }));
      expect(box.width, name).toBeGreaterThanOrEqual(44);
      expect(box.height, name).toBeGreaterThanOrEqual(44);
    }
    const input = await size(d.getByRole('textbox', { name: 'New preset' }));
    expect(input.height).toBeGreaterThanOrEqual(44);
    await closeSettings(page);
    const all = await chips(page).all();
    expect(all).toHaveLength(6);
    for (const chip of all) {
      const box = await size(chip);
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    const overflow = await page.evaluate<number>(
      'document.documentElement.scrollWidth - document.documentElement.clientWidth',
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
