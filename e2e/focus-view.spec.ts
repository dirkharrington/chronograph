import type { Page } from '@playwright/test';
import { expect, isPhone, openApp, startTimer, test, WINDOWS_UA } from './fixtures';

test.use({ userAgent: WINDOWS_UA }); // Alt+Shift works everywhere; the UA only keeps the rest steady

const enterButton = (page: Page) => page.getByRole('button', { name: 'Focus view' });
const leaveButton = (page: Page) => page.getByRole('button', { name: 'Leave focus view' });
const live = (page: Page) => page.getByTestId('live-announcer');
const digits = (page: Page) => page.getByTestId('countdown-digits');
const bar = (page: Page) => page.getByRole('textbox', { name: 'Set a timer' });
const fullscreenIsRoot = (page: Page) =>
  page.evaluate<boolean>('document.fullscreenElement === document.documentElement');
const fullscreenNone = (page: Page) =>
  page.evaluate<boolean>('document.fullscreenElement === null');
const storage = (page: Page) =>
  page.evaluate<string>('JSON.stringify(Object.entries(localStorage).sort())');

async function expectFocusLayout(page: Page) {
  await expect(page.getByRole('banner')).toBeHidden();
  await expect(page.getByRole('form', { name: 'New timer' })).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Recent' })).toBeHidden();
  await expect(page.getByRole('heading', { level: 1, name: 'tea' })).toBeVisible();
  await expect(digits(page)).toBeVisible();
  await expect(page.getByRole('progressbar')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reset' })).toBeVisible();
  await expect(leaveButton(page)).toBeVisible();
}

test.describe('focus view', () => {
  test('enters fullscreen from the button and shows only the timer', async ({ page }) => {
    await openApp(page);
    await startTimer(page, 'tea 4m');
    await enterButton(page).click();
    // Positive control that headless Chromium grants fullscreen.
    // Polled: the browser sets document.fullscreenElement asynchronously, some time after the click returns.
    await expect.poll(() => fullscreenIsRoot(page)).toBe(true);
    await expectFocusLayout(page);
    await expect(live(page)).toHaveText('Focus view on');
  });

  test('Esc leaves and never stops; a second Esc stops', async ({ page, browserName }, info) => {
    test.skip(isPhone(info.project.name), 'Keys are a desktop keyboard feature (design 2.3)');
    await openApp(page);
    await startTimer(page, 'tea 4m');
    await enterButton(page).click();
    await expect.poll(() => fullscreenIsRoot(page)).toBe(true);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('banner')).toBeVisible();
    await expect.poll(() => fullscreenNone(page)).toBe(true);
    await page.clock.runFor(2000);
    await expect(digits(page)).toHaveText('3:58');
    await expect(enterButton(page)).toBeFocused();
    // Headless Firefox in CI never unlocks audio, so the sound-check line takes the polite live region
    // after Esc; the announcement itself is covered on Chromium and WebKit and by the unit tests.
    if (browserName !== 'firefox') await expect(live(page)).toHaveText('Focus view off');
    // Positive control: the second Esc stops the timer.
    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { level: 1, name: 'Ready' })).toBeVisible();
  });

  test('a browser exit leaves; Esc inside the grace keeps the timer, Esc after it stops', async ({
    page,
  }, info) => {
    test.skip(isPhone(info.project.name), 'Keys are a desktop keyboard feature (design 2.3)');
    await openApp(page);
    await startTimer(page, 'tea 4m');
    await enterButton(page).click();
    await expect.poll(() => fullscreenIsRoot(page)).toBe(true);
    await page.evaluate('document.exitFullscreen()');
    await expect(page.getByRole('banner')).toBeVisible();
    // Half a second is inside FOCUS_VIEW_ESC_GRACE_MS (1000 ms): this Esc does nothing, as focus view has already gone
    // (design 3.14).
    await page.clock.runFor(500);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { level: 1, name: 'tea' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
    // 500 ms + 1000 ms is past the grace window, so this Esc is a normal one and stops the timer.
    await page.clock.runFor(1000);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { level: 1, name: 'Ready' })).toBeVisible();
  });

  test('Alt+Shift+F toggles, also from the bar, which keeps its text', async ({ page }, info) => {
    test.skip(isPhone(info.project.name), 'Keys are a desktop keyboard feature (design 2.3)');
    await openApp(page);
    await startTimer(page, 'tea 4m');
    await page.keyboard.press('Alt+Shift+KeyF');
    await expect(leaveButton(page)).toBeVisible();
    await page.keyboard.press('Alt+Shift+KeyF');
    await expect(leaveButton(page)).toHaveCount(0);
    await bar(page).focus();
    await bar(page).pressSequentially('tea');
    await page.keyboard.press('Alt+Shift+KeyF');
    await expect(leaveButton(page)).toBeVisible();
    await page.keyboard.press('Alt+Shift+KeyF');
    await expect(leaveButton(page)).toHaveCount(0);
    await expect(bar(page)).toHaveValue('tea');
  });

  test('works without fullscreen: the same view in the window', async ({ page }, info) => {
    test.skip(isPhone(info.project.name), 'Keys are a desktop keyboard feature (design 2.3)');
    // fullscreenEnabled false makes the fullscreen port report itself unavailable, so focus view runs CSS-only.
    await page.addInitScript({
      content:
        "Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => false, configurable: true });",
    });
    await openApp(page);
    await startTimer(page, 'tea 4m');
    await enterButton(page).click();
    await expectFocusLayout(page);
    expect(await fullscreenNone(page)).toBe(true);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('banner')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
    await page.clock.runFor(1000);
    await expect(digits(page)).not.toHaveText('0:00');
  });

  test('typing does nothing; Space pauses and resumes; Alt+Shift+2 restarts a card', async ({
    page,
  }, info) => {
    test.skip(isPhone(info.project.name), 'Keys are a desktop keyboard feature (design 2.3)');
    await openApp(page);
    await startTimer(page, 'tea 4m');
    await page.getByRole('button', { name: 'Stop', exact: true }).click(); // a start adds a tile now (B16)
    await startTimer(page, 'nap 20m');
    await enterButton(page).click();
    await page.keyboard.press('a');
    await page.keyboard.press('Space');
    await expect(page.getByTestId('paused-badge')).toBeVisible();
    await page.keyboard.press('Space');
    await expect(page.getByTestId('paused-badge')).toHaveCount(0);
    await page.keyboard.press('Alt+Shift+Digit2');
    // Card 2 is tea: it is added beside nap, and focus view stays on.
    await expect(page.locator('section[data-timer-id]')).toHaveCount(2);
    await expect(page.getByRole('heading', { level: 2, name: 'tea' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'nap' })).toBeVisible();
    await expect(leaveButton(page)).toBeVisible();
    await leaveButton(page).click();
    await expect(bar(page)).toHaveValue('');
  });

  test('the time’s-up alert shows over focus view, which stays on after Stop', async ({ page }) => {
    await openApp(page);
    await startTimer(page, 'tea 5s');
    await enterButton(page).click();
    await page.clock.runFor(5000);
    const alert = page.getByTestId('times-up');
    await expect(alert).toBeVisible();
    await alert.getByRole('button', { name: /stop/i }).click();
    await expect(alert).toBeHidden();
    await expect(leaveButton(page)).toBeVisible();
  });

  test('a reload shows the normal page and storage is untouched by focus view', async ({
    page,
  }) => {
    await openApp(page);
    const empty = await storage(page);
    await startTimer(page, 'tea 4m');
    const running = await storage(page);
    expect(running, 'starting a timer changes storage').not.toBe(empty);
    await enterButton(page).click();
    await expect(leaveButton(page)).toBeVisible();
    expect(await storage(page)).toBe(running);
    await page.reload();
    await expect(page.getByRole('banner')).toBeVisible();
    await expect(leaveButton(page)).toHaveCount(0);
    expect(await storage(page)).toBe(running);
    await enterButton(page).click();
    await leaveButton(page).click();
    expect(await storage(page)).toBe(running);
  });

  test('at 360 px a 24-hour timer has no horizontal scroll and 44 px targets', async ({
    page,
  }, info) => {
    test.skip(!isPhone(info.project.name), 'Phone layout only');
    await openApp(page);
    await startTimer(page, 'tea 24h');
    await expect(digits(page)).toHaveText('24:00:00');
    await enterButton(page).click();
    await expect(leaveButton(page)).toBeVisible();
    const overflow = await page.evaluate<number>(
      'document.documentElement.scrollWidth - document.documentElement.clientWidth',
    );
    expect(overflow).toBeLessThanOrEqual(0);
    const viewport = page.viewportSize();
    for (const name of ['Leave focus view', 'Pause', 'Reset']) {
      const box = await page.getByRole('button', { name }).boundingBox();
      const width = Math.round((box?.width ?? 0) * 100) / 100;
      const height = Math.round((box?.height ?? 0) * 100) / 100;
      expect(width, `${name} width`).toBeGreaterThanOrEqual(44);
      expect(height, `${name} height`).toBeGreaterThanOrEqual(44);
      expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(viewport?.width ?? 0);
    }
  });
});
