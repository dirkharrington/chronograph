import { expect, openApp, showRecents, startTimer, test } from './fixtures';

// --color-focus is checked against the card surface (tests/theme/contrast.test.ts), not against photos, so the whole
// ring has to stay on the card.
test('focus rings on a recent card stay on its surface', async ({ page }) => {
  await openApp(page);
  await startTimer(page, 'tea 4m');
  await showRecents(page);
  const card = page.getByTestId('recent-card');
  const buttons = card.getByRole('button');
  await expect(buttons).toHaveCount(4);
  await page.keyboard.press('Tab'); // keyboard use, so focus() below counts as :focus-visible
  for (const button of await buttons.all()) {
    await button.focus();
    await expect(button).toHaveCSS('outline-style', 'solid');
    const reach = await page.evaluate<number>(`(() => {
      const css = getComputedStyle(document.activeElement);
      return parseFloat(css.outlineOffset) + parseFloat(css.outlineWidth);
    })()`);
    // Both are measured after focus(), which can scroll the page.
    const cardBox = await card.boundingBox();
    const box = await button.boundingBox();
    if (cardBox === null || box === null) throw new Error('not rendered');
    const name = (await button.textContent()) ?? '';
    expect(box.x - reach, `${name} left`).toBeGreaterThanOrEqual(cardBox.x);
    expect(box.y - reach, `${name} top`).toBeGreaterThanOrEqual(cardBox.y);
    expect(box.x + box.width + reach, `${name} right`).toBeLessThanOrEqual(
      cardBox.x + cardBox.width,
    );
    expect(box.y + box.height + reach, `${name} bottom`).toBeLessThanOrEqual(
      cardBox.y + cardBox.height,
    );
  }
});
