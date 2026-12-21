import type { Page } from '@playwright/test';
import {
  expect,
  isPhone,
  LINUX_FIREFOX_UA,
  openApp,
  startTimer,
  test,
  WINDOWS_UA,
} from './fixtures';

const bar = (page: Page) => page.getByRole('textbox', { name: 'Set a timer' });
/** Stops the one running timer, if any: a start now adds a tile instead of replacing it (B16). */
async function stopRunning(page: Page): Promise<void> {
  const stop = page.getByRole('button', { name: 'Stop', exact: true });
  if ((await stop.count()) > 0) await stop.click();
}
const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

async function recordPrevented(page: Page) {
  await page.evaluate(`(() => {
    window.__prevented = [];
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Digit1') window.__prevented.push(e.defaultPrevented);
    });
  })()`);
}
const prevented = (page: Page): Promise<boolean[]> => page.evaluate('window.__prevented');

test.describe('Alt+Shift+digit on Windows', () => {
  test.use({ userAgent: WINDOWS_UA });

  test('restarts cards from the page and from the bar, keeping pinned order', async ({
    page,
  }, info) => {
    test.skip(isPhone(info.project.name), 'Keys are a desktop keyboard feature (design 2.3)');
    await openApp(page);
    await startTimer(page, 'tea 4m');
    await stopRunning(page);
    await startTimer(page, 'nap 20m');
    await stopRunning(page);
    await startTimer(page, 'sip 1m');
    await stopRunning(page);
    // Order: sip, nap, tea. Alt+Shift+2 restarts the second.
    await page.keyboard.press('Alt+Shift+Digit2');
    await expect(heading(page, 'nap')).toBeVisible();
    await stopRunning(page);
    await page.keyboard.press('Alt+Shift+Digit1');
    await expect(heading(page, 'nap')).toBeVisible(); // nap moved to the front, so card 1 is nap

    await stopRunning(page);
    await bar(page).focus();
    await bar(page).pressSequentially('tea');
    await page.keyboard.press('Alt+Shift+Digit2');
    await expect(heading(page, 'sip')).toBeVisible();
    await expect(bar(page)).toHaveValue('tea');
    // Positive control: Shift+Digit2 alone types a character in the bar.
    await page.keyboard.press('Shift+Digit2');
    await expect(bar(page)).toHaveValue('tea@');
  });

  test('a pinned third card is card 1 and the order is unchanged', async ({ page }, info) => {
    test.skip(isPhone(info.project.name), 'Keys are a desktop keyboard feature (design 2.3)');
    await openApp(page);
    await startTimer(page, 'tea 4m');
    await stopRunning(page);
    await startTimer(page, 'nap 20m');
    await stopRunning(page);
    await startTimer(page, 'sip 1m');
    await stopRunning(page);
    await page.getByRole('button', { name: 'Pin tea, 4 min' }).click();
    await page.keyboard.press('Alt+Shift+Digit1');
    await expect(heading(page, 'tea')).toBeVisible();
    const cards = page.getByTestId('recent-card');
    await expect(cards.first().getByRole('button').first()).toHaveAccessibleName(
      'Restart tea 4 min',
    );
    await expect(cards.nth(1).getByRole('button').first()).toHaveAccessibleName(
      'Restart sip 1 min',
    );
  });

  test('Settings lists the Alt+1 to 9, 0 row', async ({ page }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByText('Keyboard shortcuts').click();
    await expect(page.getByTestId('keyboard-shortcuts').locator('dt')).toHaveText([
      'Alt+Shift+1 to 9, 0',
      'Alt+1 to 9, 0',
      '/ or start typing',
      'Enter',
      'Space',
      'Esc',
      'Alt+Shift+F',
    ]);
  });
});

test.describe('Alt+Shift+digit on Linux Firefox', () => {
  test.use({ userAgent: LINUX_FIREFOX_UA });

  test('plain Alt+digit is left to the browser; Alt+Shift+digit restarts', async ({
    page,
  }, info) => {
    test.skip(isPhone(info.project.name), 'Keys are a desktop keyboard feature (design 2.3)');
    await openApp(page, {
      seed: {
        'chronograph.pins': {
          version: 1,
          items: [
            { id: '10000001-1e2f-4a3b-8c9d-0e1f2a3b4c5d', label: 'tea', durationSeconds: 240 },
          ],
        },
      },
    });
    await expect(heading(page, 'Ready')).toBeVisible();
    await recordPrevented(page);

    await page.keyboard.press('Alt+Digit1');
    await expect(heading(page, 'Ready')).toBeVisible();
    expect(await prevented(page)).toEqual([false]);

    await page.keyboard.press('Alt+Shift+Digit1');
    await expect(heading(page, 'tea')).toBeVisible();
    expect((await prevented(page)).at(-1)).toBe(true);

    await expect(page.getByRole('button', { name: 'Restart tea 4 min' })).toHaveAttribute(
      'aria-keyshortcuts',
      'Alt+Shift+1',
    );
  });

  test('Settings has no Alt+1 to 9, 0 row', async ({ page }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByText('Keyboard shortcuts').click();
    const terms = page.getByTestId('keyboard-shortcuts').locator('dt');
    await expect(terms).toHaveText([
      'Alt+Shift+1 to 9, 0',
      '/ or start typing',
      'Enter',
      'Space',
      'Esc',
      'Alt+Shift+F',
    ]);
  });
});

test.describe('Keyboard shortcuts list layout', () => {
  test('summary is a 44 px target, and nothing scrolls sideways', async ({ page }, info) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Settings' }).click();
    const summary = page.getByText('Keyboard shortcuts');
    await summary.click();
    const box = await summary.boundingBox();
    expect(Math.round((box?.height ?? 0) * 100) / 100).toBeGreaterThanOrEqual(44);
    if (isPhone(info.project.name)) {
      const list = page.getByTestId('keyboard-shortcuts');
      await list.scrollIntoViewIfNeeded();
      const overflow = await page.evaluate(
        'document.documentElement.scrollWidth - document.documentElement.clientWidth',
      );
      expect(overflow).toBeLessThanOrEqual(0);
      const dialogOverflow = await page
        .getByRole('dialog', { name: 'Settings' })
        .evaluate(
          (el: { scrollWidth: number; clientWidth: number }) => el.scrollWidth - el.clientWidth,
        );
      expect(dialogOverflow).toBeLessThanOrEqual(0);
    }
  });
});
