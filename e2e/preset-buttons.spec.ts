import type { Locator } from '@playwright/test';
import { expect, openApp, test } from './fixtures';

const round = (n: number) => Math.round(n * 100) / 100;

async function box(locator: Locator) {
  await locator.scrollIntoViewIfNeeded();
  const b = await locator.boundingBox();
  if (b === null) throw new Error('not rendered');
  return b;
}

test.describe('preset rows at phone width', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test('Edit and Remove share one line, stay apart and keep 44 px targets', async ({ page }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Settings' }).click();
    const d = page.getByRole('dialog', { name: 'Settings' });
    await expect(d).toBeVisible();
    const input = d.getByRole('textbox', { name: 'New preset' });
    await input.fill(`${'x'.repeat(40)} 4m`);
    await input.press('Enter');
    await expect(input).toHaveValue('');

    const rows = d
      .getByRole('listitem')
      .filter({ has: page.getByRole('button', { name: /^Edit / }) });
    const rowCount = await rows.count();
    expect(rowCount).toBeGreaterThanOrEqual(6);
    for (let i = 0; i < rowCount; i++) {
      const row = rows.nth(i);
      const edit = await box(row.getByRole('button', { name: /^Edit / }));
      const remove = await box(row.getByRole('button', { name: /^Remove / }));
      expect(Math.abs(round(edit.y) - round(remove.y))).toBeLessThanOrEqual(1);
      expect(edit.x + edit.width).toBeLessThanOrEqual(remove.x);
      expect(edit.width).toBeGreaterThanOrEqual(44);
      expect(edit.height).toBeGreaterThanOrEqual(44);
      expect(remove.width).toBeGreaterThanOrEqual(44);
      expect(remove.height).toBeGreaterThanOrEqual(44);
    }

    const long = d.getByRole('listitem').last();
    await long.getByRole('button', { name: /^Edit / }).click();
    const field = await box(long.getByRole('textbox'));
    const save = await box(long.getByRole('button', { name: 'Save' }));
    const cancel = await box(long.getByRole('button', { name: 'Cancel' }));
    expect(Math.abs(round(save.y) - round(cancel.y))).toBeLessThanOrEqual(1);
    expect(save.x + save.width).toBeLessThanOrEqual(cancel.x);
    expect(field.x + field.width).toBeLessThanOrEqual(save.x);
    expect(field.width).toBeGreaterThan(44);
    expect(save.height).toBeGreaterThanOrEqual(44);
  });
});
