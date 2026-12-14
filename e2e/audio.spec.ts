import { activeRunning, expect, isPhone, openApp, test } from './fixtures';

test.describe('audio unlock (design 3.6)', () => {
  // CI run 49184324338: on Firefox the hint stays after the gesture. The runner has no audio device, and headless
  // Firefox then never moves an AudioContext to "running", so unlock() (which needs state "running") stays locked.
  // This is the environment, not the app: the unlock logic is covered by src/audio/audioService.test.ts.
  test.skip(
    ({ browserName }) => browserName === 'firefox',
    'headless Firefox on a CI runner without an audio device never reaches AudioContext "running"',
  );

  test('a tap (phone) or click (desktop) on the ringing alert turns on sound', async ({
    page,
  }, info) => {
    // Seeded and reloaded, so no key or pointer gesture has happened yet and audio is still locked when it rings.
    await openApp(page, { seed: activeRunning('tea', 240, 5000) });
    await page.clock.runFor(5000);
    const alert = page.getByTestId('times-up');
    await expect(alert).toBeVisible();
    const hint = page.getByTestId('audio-locked-hint');
    await expect(hint).toHaveText('Click anywhere to turn on sound');

    const target = alert.getByRole('heading', { name: "Time's up" });
    if (isPhone(info.project.name)) {
      await target.tap(); // touch: pointerup is the activating event, never pointerdown
    } else {
      await target.click();
    }
    await expect(hint).toBeHidden();
    await expect(alert).toBeVisible(); // a tap on the text does not stop the alarm
  });

  test('pressing a key also turns on sound', async ({ page }) => {
    await openApp(page, { seed: activeRunning('tea', 240, 5000) });
    await page.clock.runFor(5000);
    await expect(page.getByTestId('audio-locked-hint')).toBeVisible();
    await page.keyboard.press('Shift');
    await expect(page.getByTestId('audio-locked-hint')).toBeHidden();
  });
});
