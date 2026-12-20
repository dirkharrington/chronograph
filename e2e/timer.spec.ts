import { activeRunning, expect, openApp, showRecents, startTimer, test } from './fixtures';

test.describe('timer flow', () => {
  test('tea 4m runs, rings on time, Stop closes the alert and the card is first', async ({
    page,
  }) => {
    await openApp(page);
    await startTimer(page, 'tea 4m');

    await expect(page.getByRole('heading', { level: 1, name: 'tea' })).toBeVisible();
    await expect(page.getByTestId('countdown-digits')).toHaveText('4:00');
    await expect(page).toHaveTitle('4:00 · tea · Chronograph');
    await page.clock.runFor(1000);
    await expect(page.getByTestId('countdown-digits')).toHaveText('3:59');
    await expect(page).toHaveTitle('3:59 · tea · Chronograph');

    await page.clock.runFor(239_000);
    const alert = page.getByTestId('times-up');
    await expect(alert).toBeVisible();
    await expect(alert).toHaveAttribute('role', 'alertdialog');
    await expect(alert.getByRole('heading', { name: "Time's up" })).toBeVisible();
    await expect(alert.getByText('tea', { exact: true })).toBeVisible();
    await expect(alert.getByText(/Ended at/)).toHaveCount(0); // on time: no "Ended at"
    await expect(alert.getByRole('button', { name: 'Stop' })).toBeFocused();
    await expect(page).toHaveTitle("Time's up: tea");
    await page.clock.runFor(1000);
    await expect(page).toHaveTitle('Chronograph'); // the flasher alternates with its base

    await alert.getByRole('button', { name: 'Stop' }).click();
    await expect(alert).toBeHidden();
    await expect(page).toHaveTitle('Chronograph');
    await expect(page.getByRole('heading', { level: 1, name: 'Ready' })).toBeVisible();

    await showRecents(page);
    const cards = page.getByTestId('recent-card');
    await expect(cards).toHaveCount(1);
    await expect(cards.first().getByRole('button', { name: 'Restart tea 4 min' })).toBeVisible();
  });

  test('Esc on the ringing alert stops it', async ({ page }) => {
    await openApp(page);
    await startTimer(page, 'tea 1m');
    await page.clock.runFor(60_000);
    const alert = page.getByTestId('times-up');
    await expect(alert).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(alert).toBeHidden();
    await expect(page.getByRole('heading', { level: 1, name: 'Ready' })).toBeVisible();
    await expect(page).toHaveTitle('Chronograph');
  });

  test('+1 min on the alert restarts the countdown for a minute', async ({ page }) => {
    await openApp(page);
    await startTimer(page, '1m');
    await page.clock.runFor(60_000);
    await page.getByRole('button', { name: '+1 min' }).click();
    await expect(page.getByTestId('times-up')).toBeHidden();
    await expect(page.getByTestId('countdown-digits')).toHaveText('1:00');
    await page.clock.runFor(60_000);
    await expect(page.getByTestId('times-up')).toBeVisible();
  });

  test('a ring more than 60 s late says when the timer ended', async ({ page }) => {
    await openApp(page);
    await startTimer(page, 'tea 1m'); // starts at 14:01:00, ends 14:02:00
    // A sleeping laptop: the clock jumps five minutes and the deadline fires once.
    await page.clock.fastForward('05:00');
    const alert = page.getByTestId('times-up');
    await expect(alert).toBeVisible();
    await expect(alert.getByText('Ended at 14:02')).toBeVisible();
    await expect(alert.getByText('tea', { exact: true })).toBeVisible();
  });

  test('pause, resume and reset', async ({ page }) => {
    await openApp(page);
    await startTimer(page, 'tea 4m');
    await page.clock.runFor(10_000);
    await page.getByRole('button', { name: 'Pause' }).click();
    await expect(page.getByTestId('paused-badge')).toBeVisible();
    await expect(page).toHaveTitle('Paused · 3:50 · tea');
    await page.clock.runFor(30_000);
    await expect(page.getByTestId('countdown-digits')).toHaveText('3:50');
    await page.getByRole('button', { name: 'Resume' }).click();
    await expect(page.getByTestId('paused-badge')).toBeHidden();
    await page.clock.runFor(1000);
    await expect(page.getByTestId('countdown-digits')).toHaveText('3:49');
    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(page.getByTestId('countdown-digits')).toHaveText('4:00');
    await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
  });

  test('an invalid entry keeps the text and shows the hint', async ({ page }) => {
    await openApp(page);
    await startTimer(page, 'tea');
    await expect(page.getByRole('textbox', { name: 'Set a timer' })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await expect(page.getByTestId('parse-preview')).toHaveText('Add a time, like 5m, 1:30 or 1h15');
    await expect(page.getByRole('textbox', { name: 'Set a timer' })).toHaveValue('tea');
  });

  test('a running timer survives a reload', async ({ page }) => {
    await openApp(page);
    await startTimer(page, 'tea 4m');
    await page.clock.runFor(30_000);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'tea' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
    const digits = await page.getByTestId('countdown-digits').textContent();
    expect(digits).toMatch(/^3:\d\d$/);
  });

  test('a ring that came due while the page was closed shows "Ended at" after a reload', async ({
    page,
  }) => {
    // About 4 min late at boot (5 at NOW): past LATE_RING_THRESHOLD_MS (60 s), so "Ended at" shows, and inside
    // RESTORE_RING_WINDOW_MS (60 min), so the restored timer rings instead of becoming a missed note.
    await openApp(page, { seed: activeRunning('tea', 240, -300_000) });
    await expect(page.getByTestId('times-up')).toBeVisible();
    await expect(page.getByText('Ended at 13:56')).toBeVisible();
  });

  test('a timer missed more than an hour ago shows a note that Dismiss clears', async ({
    page,
  }) => {
    // Two hours late is beyond RESTORE_RING_WINDOW_MS (60 min), so boot restores to idle with a missed note.
    await openApp(page, { seed: activeRunning('tea', 240, -7_200_000) });
    const note = page.getByTestId('missed-note');
    await expect(note).toBeVisible();
    await expect(note).toContainText('tea');
    await expect(page.getByTestId('times-up')).toBeHidden();
    await page.getByRole('button', { name: 'Dismiss' }).click();
    await expect(note).toBeHidden();
  });
});
