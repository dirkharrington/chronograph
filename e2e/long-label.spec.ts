import type { Page } from '@playwright/test';
import { activeRunning, expect, openApp, test } from './fixtures';

// The longest label the parser accepts (40 characters), in the widest letter and with no space to break at.
const LABEL = 'W'.repeat(40);

async function expectNoOverflow(page: Page, testId: string): Promise<void> {
  const text = page.getByTestId(testId);
  await expect(text).toContainText(LABEL);
  const inner = await page.evaluate<number>(`(() => {
    const el = document.querySelector('[data-testid="${testId}"]');
    return el.scrollWidth - el.clientWidth;
  })()`);
  expect(inner, 'text inside its box').toBeLessThanOrEqual(0);
  const box = await text.boundingBox();
  const width = page.viewportSize()?.width ?? 0;
  expect(box?.x ?? -1, 'left edge on screen').toBeGreaterThanOrEqual(0);
  expect((box?.x ?? 0) + (box?.width ?? width + 1), 'right edge on screen').toBeLessThanOrEqual(
    width,
  );
}

test.describe('a 40-character label with no spaces wraps', () => {
  test('in the entry preview', async ({ page }) => {
    await openApp(page);
    await page.getByRole('textbox', { name: 'Set a timer' }).fill(`${LABEL} 4m`);
    await expectNoOverflow(page, 'parse-preview');
  });

  test('in the missed note', async ({ page }) => {
    // Two hours late is past the 60 min restore window, so boot shows the missed note.
    await openApp(page, { seed: activeRunning(LABEL, 240, -7_200_000) });
    await expectNoOverflow(page, 'missed-note');
  });
});
