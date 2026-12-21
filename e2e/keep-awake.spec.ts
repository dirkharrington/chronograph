import type { Page } from '@playwright/test';
import { expect, isPhone, openApp, startTimer, test, WINDOWS_UA } from './fixtures';

test.use({ userAgent: WINDOWS_UA });

type Mode = 'ok' | 'reject' | 'absent' | 'real';

const enterButton = (page: Page) => page.getByRole('button', { name: 'Focus view' });
const leaveButton = (page: Page) => page.getByRole('button', { name: 'Leave focus view' });
const live = (page: Page) => page.getByTestId('live-announcer');
const log = (page: Page) => page.evaluate<string[]>('window.__wl.log');

/** Installs a recording wake lock (or none, or a refusing one) and an overridable visibilityState. */
async function installWakeLock(page: Page, mode: Mode): Promise<void> {
  await page.addInitScript(`(() => {
    const m = ${JSON.stringify(mode)};
    const w = window;
    w.__wl = { log: [], sentinels: [], vis: 'visible' };
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => w.__wl.vis });
    if (m === 'real') return;
    if (m === 'absent') {
      Reflect.deleteProperty(Navigator.prototype, 'wakeLock');
      return;
    }
    Object.defineProperty(Navigator.prototype, 'wakeLock', {
      configurable: true,
      get: () => ({
        request(type) {
          w.__wl.log.push('request:' + type);
          if (m === 'reject') return Promise.reject(new DOMException('refused', 'NotAllowedError'));
          const sentinel = {
            released: false,
            release() {
              w.__wl.log.push('release');
              sentinel.released = true;
              return Promise.resolve();
            },
          };
          w.__wl.sentinels.push(sentinel);
          return Promise.resolve(sentinel);
        },
      }),
    });
  })()`);
}

async function setVisibility(page: Page, state: 'hidden' | 'visible'): Promise<void> {
  await page.evaluate(
    `window.__wl.vis = '${state}'; document.dispatchEvent(new Event('visibilitychange'))`,
  );
}

test.describe('keep the screen awake in focus view', () => {
  test('requests on entering and releases on every way out', async ({ page }, info) => {
    await installWakeLock(page, 'ok');
    await openApp(page);
    await startTimer(page, 'tea 5m');
    // Positive control for the no-request checks: nothing before entering.
    expect(await log(page)).toEqual([]);

    await enterButton(page).click();
    await expect(live(page)).toHaveText('Focus view on');
    expect(await log(page)).toEqual(['request:screen']);
    await leaveButton(page).click();
    await expect(live(page)).toHaveText('Focus view off');
    await expect.poll(() => log(page)).toEqual(['request:screen', 'release']);

    if (isPhone(info.project.name)) return; // keys are a desktop feature

    await page.keyboard.press('Alt+Shift+KeyF');
    await expect(live(page)).toHaveText('Focus view on');
    await page.keyboard.press('Escape');
    await expect(live(page)).toHaveText('Focus view off');
    await expect
      .poll(() => log(page))
      .toEqual(['request:screen', 'release', 'request:screen', 'release']);

    await enterButton(page).click();
    await expect
      .poll(() => page.evaluate<boolean>('document.fullscreenElement !== null'))
      .toBe(true);
    await page.evaluate('document.exitFullscreen()');
    await expect(live(page)).toHaveText('Focus view off');
    await expect
      .poll(() => log(page))
      .toEqual([
        'request:screen',
        'release',
        'request:screen',
        'release',
        'request:screen',
        'release',
      ]);
  });

  test('asks again after the tab was hidden, and not while held', async ({ page }) => {
    await installWakeLock(page, 'ok');
    await openApp(page);
    await startTimer(page, 'tea 5m');
    await enterButton(page).click();
    await expect(live(page)).toHaveText('Focus view on');
    expect(await log(page)).toEqual(['request:screen']);

    // Focus is one of the app's wake events, but the lock is still held, so it must not ask again.
    await page.evaluate('window.dispatchEvent(new Event("focus"))');
    expect(await log(page)).toEqual(['request:screen']);

    // The browser releases the lock when the tab is hidden.
    // With the sentinel released, isHeld() is false, so the next wake event (visible again) asks a second time.
    await page.evaluate('window.__wl.sentinels[0].released = true');
    await setVisibility(page, 'hidden');
    await setVisibility(page, 'visible');
    await expect.poll(() => log(page)).toEqual(['request:screen', 'request:screen']);
  });

  test('pause, stop and a ring release nothing; a timer outside focus view requests nothing', async ({
    page,
  }) => {
    await installWakeLock(page, 'ok');
    await openApp(page);
    await startTimer(page, 'tea 5s');
    await page.clock.runFor(1000);
    expect(await log(page)).toEqual([]);
    await page.getByRole('button', { name: 'Stop', exact: true }).click(); // a start adds a tile now (B16)

    await startTimer(page, 'tea 5s');
    await enterButton(page).click();
    await expect(live(page)).toHaveText('Focus view on');
    await page.getByRole('button', { name: 'Pause' }).click();
    await page.getByRole('button', { name: 'Resume' }).click();
    // The timer is 5 s; 6 s leaves a margin so the deadline has passed and the alert is up.
    await page.clock.runFor(6000);
    const alert = page.getByTestId('times-up');
    await expect(alert).toBeVisible();
    expect(await log(page)).toEqual(['request:screen']);
    await alert.getByRole('button', { name: /stop/i }).click();
    await expect(alert).toBeHidden();
    await expect(leaveButton(page)).toBeVisible();
    expect(await log(page)).toEqual(['request:screen']);
  });

  for (const mode of ['reject', 'absent'] as const) {
    test(`focus view works silently when the lock is ${mode === 'reject' ? 'refused' : 'missing'}`, async ({
      page,
    }) => {
      const errors: Error[] = [];
      page.on('pageerror', (e) => errors.push(e));
      await installWakeLock(page, mode);
      await openApp(page);
      expect(await page.evaluate<boolean>("'wakeLock' in navigator")).toBe(mode === 'reject');
      await startTimer(page, 'tea 5m');
      await enterButton(page).click();
      await expect(live(page)).toHaveText('Focus view on');
      await leaveButton(page).click();
      await expect(live(page)).toHaveText('Focus view off');
      await expect(page.getByRole('alert')).toHaveCount(0);
      expect(errors).toEqual([]);
      if (mode === 'reject') expect(await log(page)).toEqual(['request:screen']);
    });
  }

  test('the real API exists in Chromium and focus view works with it', async ({ page }) => {
    const errors: Error[] = [];
    page.on('pageerror', (e) => errors.push(e));
    await installWakeLock(page, 'real');
    await openApp(page);
    expect(await page.evaluate<boolean>("typeof navigator.wakeLock?.request === 'function'")).toBe(
      true,
    );
    await startTimer(page, 'tea 5m');
    await enterButton(page).click();
    await expect(live(page)).toHaveText('Focus view on');
    await leaveButton(page).click();
    await expect(live(page)).toHaveText('Focus view off');
    expect(errors).toEqual([]);
  });
});
