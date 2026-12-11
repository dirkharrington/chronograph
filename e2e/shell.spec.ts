import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('shell renders landmarks and has no axe violations', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('banner')).toContainText('Chronograph');
  await expect(page.getByRole('heading', { level: 1, name: 'Ready' })).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
