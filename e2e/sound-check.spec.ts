import {
  activeRunning,
  expect,
  isPhone,
  openApp,
  startTimer,
  test,
  type OpenOptions,
} from './fixtures';
import type { Page } from '@playwright/test';

const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';

const settings = (volume: number, theme: 'light' | 'dark' = 'light') => ({
  'chronograph.settings': {
    version: 1,
    soundId: 'chime',
    volume,
    backgroundId: 'plain',
    theme,
    notificationsEnabled: false,
  },
});

const notice = (page: Page) => page.getByTestId('sound-check-notice');
const checks = (page: Page) =>
  page.evaluate<(string | null)[]>(
    `Array.from(document.querySelectorAll('[data-testid="sound-check-notice"] li[data-check]'), (el) => el.getAttribute('data-check'))`,
  );

/** Opens the app and starts a 4-minute timer; the notice is evaluated 1000 ms later. */
async function startAndWait(page: Page, options: OpenOptions = {}): Promise<void> {
  await openApp(page, options);
  await startTimer(page, 'tea 4m');
  await expect(page.getByTestId('countdown-digits')).toHaveText('4:00');
  await page.clock.runFor(1000);
}

test.describe('sound check on a desktop', () => {
  test('a restored timer shows "locked" until the first gesture', async ({ page, browserName }) => {
    // Same cause as e2e/audio.spec.ts: headless Firefox on a CI runner without an audio device never reaches
    // AudioContext "running", so the "locked" line never goes. Unlock is covered by src/audio/audioService.test.ts.
    test.skip(
      browserName === 'firefox',
      'headless Firefox on a CI runner never reaches AudioContext "running"',
    );
    await openApp(page, { seed: activeRunning('tea', 240, 240_000) });
    await expect(page.getByRole('heading', { level: 1, name: 'tea' })).toBeVisible();
    await page.clock.runFor(1000);
    await expect(notice(page).locator('li[data-check="locked"]')).toHaveText(
      'Sound is off until you tap or press a key on this page.',
    );
    await page.getByRole('heading', { level: 1, name: 'tea' }).click();
    // The phone project is mobile, so its notice stays for the background caution; the locked line goes on both.
    await expect(page.locator('li[data-check="locked"]')).toHaveCount(0);
  });

  test('volume 0 set from the keyboard shows a line that Dismiss hides, with focus on the timer', async ({
    page,
  }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Settings' }).click();
    const slider = page.getByRole('slider', { name: 'Volume' });
    await slider.focus();
    await slider.press('Home');
    await expect(slider).toHaveAttribute('aria-valuetext', '0%, alarm silent');
    await expect(
      page.getByTestId('settings-sound-check').locator('li[data-check="volume-zero"]'),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Close' }).click();
    await startTimer(page, 'tea 4m');
    await page.clock.runFor(1000);
    await expect(notice(page).locator('li[data-check="volume-zero"]')).toBeVisible();
    await page.getByRole('button', { name: 'Dismiss sound check' }).click();
    await expect(notice(page)).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'tea' })).toBeFocused();
  });
});

test.describe('sound check on an iPhone', () => {
  test.use({ userAgent: IPHONE_UA, hasTouch: true });
  // Same cause as e2e/audio.spec.ts: headless Firefox on a CI runner without an audio device never moves an
  // AudioContext to "running", so audio stays locked and the "locked" line never goes. The environment, not the app:
  // soundCheck and unlock are covered by src/audio/soundCheck.test.ts and src/audio/audioService.test.ts.
  test.skip(
    ({ browserName }) => browserName === 'firefox',
    'headless Firefox on a CI runner without an audio device never reaches AudioContext "running"',
  );

  test('lists the background caution then the volume hint, and Settings repeats them', async ({
    page,
  }) => {
    // Defining audioSession makes this iPhone look like one that has the API, so no silent-switch line is listed
    // (the next test is the positive control without it).
    await page.addInitScript({ content: "navigator.audioSession = { type: 'auto' };" });
    await startAndWait(page);
    expect(await checks(page)).toEqual(['mobile-background', 'apple-volume-hint']);
    await page.getByRole('button', { name: 'Settings' }).click();
    const block = page.getByTestId('settings-sound-check');
    await expect(block.locator('li[data-check]')).toHaveCount(2);
    await expect(block.locator('li[data-check="apple-volume-hint"]')).toBeVisible();
  });

  test('an iOS without audioSession lists the silent switch first (positive control)', async ({
    page,
  }) => {
    await startAndWait(page);
    expect(await checks(page)).toEqual(['ios-silent-switch', 'mobile-background']);
  });

  test('Dismiss is a 44 px target and three lines do not scroll sideways', async ({
    page,
  }, testInfo) => {
    await page.addInitScript({ content: "navigator.audioSession = { type: 'auto' };" });
    await startAndWait(page, { seed: settings(0) });
    expect(await checks(page)).toEqual(['volume-zero', 'mobile-background', 'apple-volume-hint']);
    const box = await page.getByRole('button', { name: 'Dismiss sound check' }).boundingBox();
    expect(Math.round((box?.width ?? 0) * 100) / 100).toBeGreaterThanOrEqual(44);
    expect(Math.round((box?.height ?? 0) * 100) / 100).toBeGreaterThanOrEqual(44);
    if (isPhone(testInfo.project.name)) {
      const overflow = await page.evaluate(
        'document.documentElement.scrollWidth - document.documentElement.clientWidth',
      );
      expect(overflow).toBeLessThanOrEqual(0);
    }
  });
});
