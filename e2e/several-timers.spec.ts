import type { Locator, Page } from '@playwright/test';
import {
  activeRunning,
  expect,
  isPhone,
  openApp,
  showRecents,
  startTimer,
  stopTimer,
  test,
  WINDOWS_UA,
} from './fixtures';

// Plain Alt+digit and Alt+Shift+digit need a user agent whose Alt+digit is free (CI is Linux).
test.use({ userAgent: WINDOWS_UA });

const tiles = (page: Page): Locator => page.locator('section[data-timer-id]');
const headings = (page: Page): Locator => tiles(page).locator('h1, h2');
const bar = (page: Page): Locator => page.getByRole('textbox', { name: 'Set a timer' });
const alertRows = (page: Page): Locator => page.getByTestId('times-up-row');
const fullToast = (page: Page): Locator => page.getByTestId('toast-timers-full');
const TIMERS_FULL = '4 timers are going. Stop one to start another.';

async function startAll(page: Page, specs: readonly string[]): Promise<void> {
  for (const spec of specs) await startTimer(page, spec);
}

async function box(
  locator: Locator,
): Promise<{ x: number; y: number; width: number; height: number }> {
  const b = await locator.boundingBox();
  if (b === null) throw new Error('element has no bounding box');
  return b;
}

/**
 * Counts looping sources started and stopped (the alarm is the only loop), and makes `AudioContext.state` read
 * "running" so the unlock completes. The sound itself is not heard; the calls are counted. Headless Firefox on a CI
 * runner with no audio device starts no loop even so (PR #128, run 50795695084: starts stayed 0), so the counts are
 * checked on the other projects only, as audio.spec.ts skips Firefox for the same reason.
 */
const AUDIO_SPY = `(() => {
  const log = { starts: 0, stops: 0 };
  window.__loops = log;
  const proto = AudioBufferSourceNode.prototype;
  const start = proto.start;
  const stop = proto.stop;
  proto.start = function (...args) { if (this.loop) log.starts += 1; return start.apply(this, args); };
  proto.stop = function (...args) { if (this.loop) log.stops += 1; return stop.apply(this, args); };
  Object.defineProperty(AudioContext.prototype, 'state', { configurable: true, get() { return 'running'; } });
})();`;
const loops = (page: Page): Promise<{ starts: number; stops: number }> =>
  page.evaluate<{ starts: number; stops: number }>('window.__loops');

const href = (page: Page): Promise<string> =>
  page.evaluate<string>(`document.querySelector('link[rel="icon"]').getAttribute('href')`);

test.describe('several timers (B16k)', () => {
  test('three timers sit in start order under "3 timers", and stopping one closes the gap', async ({
    page,
  }, info) => {
    await openApp(page);
    await startAll(page, ['tea 4m', 'rice 2m', 'egg 6m']);
    await expect(page.locator('h1#timers-heading')).toHaveText('3 timers');
    await expect(headings(page)).toHaveText(['tea', 'rice', 'egg']);

    const riceBefore = await box(tiles(page).nth(1));
    await stopTimer(page, 'rice');
    await expect(page.locator('h1#timers-heading')).toHaveText('2 timers');
    await expect(headings(page)).toHaveText(['tea', 'egg']);
    const tea = await box(tiles(page).nth(0));
    const egg = await box(tiles(page).nth(1));
    if (isPhone(info.project.name)) {
      // One column: egg moves up into the place rice had.
      expect(egg.y).toBeCloseTo(riceBefore.y, 0);
    } else {
      // Columns: egg takes the second column of the same row as tea and does not overlap it.
      expect(egg.y).toBeCloseTo(tea.y, 0);
      expect(egg.x).toBeGreaterThanOrEqual(tea.x + tea.width - 1);
    }
  });

  test('a fifth start is refused from the bar, a chip, a card and Alt+Shift+digit, and records nothing', async ({
    page,
  }, info) => {
    await openApp(page);
    await startTimer(page, 'old 1m');
    await stopTimer(page, 'old'); // a card for a timer that is not running, to restart later
    await startAll(page, ['a 4m', 'b 3m', 'c 2m', 'd 1m']);
    await expect(tiles(page)).toHaveCount(4);
    await expect(fullToast(page)).toBeHidden();
    await showRecents(page);
    const cards = page.getByTestId('recent-card');
    await expect(cards).toHaveCount(5);

    // The bar keeps its text and its focus.
    await bar(page).fill('soup 5m');
    await bar(page).press('Enter');
    await expect(fullToast(page)).toContainText(TIMERS_FULL);
    await expect(bar(page)).toHaveValue('soup 5m');
    await expect(bar(page)).toBeFocused();
    await expect(tiles(page)).toHaveCount(4);

    // A preset chip, a recent card and (desktop) Alt+Shift+5 are refused too.
    await page.getByRole('button', { name: '5 min', exact: true }).click();
    await expect(tiles(page)).toHaveCount(4);
    await showRecents(page);
    await page.getByRole('button', { name: 'Restart old 1 min' }).click();
    await expect(tiles(page)).toHaveCount(4);
    if (!isPhone(info.project.name)) {
      // Card 5 is "old" (newest first: d, c, b, a, old).
      await page.keyboard.press('Alt+Shift+Digit5');
      await expect(tiles(page)).toHaveCount(4);
    }
    await expect(fullToast(page)).toBeVisible();
    await expect(headings(page)).toHaveText(['a', 'b', 'c', 'd']);

    // Nothing new in recents (the same five cards), and no "soup" or 5-minute card.
    await showRecents(page);
    await expect(cards).toHaveCount(5);
    await expect(page.getByRole('button', { name: /^Restart soup/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Restart 5 min' })).toHaveCount(0);

    // Positive control: with a place free, the same text starts a timer and the toast goes.
    await stopTimer(page, 'a');
    await expect(fullToast(page)).toBeHidden();
    await bar(page).fill('soup 5m');
    await bar(page).press('Enter');
    await expect(headings(page)).toHaveText(['b', 'c', 'd', 'soup']);
  });

  test('two timers ring into one alert, one sound, until the last is stopped', async ({
    page,
    browserName,
  }) => {
    await page.addInitScript({ content: AUDIO_SPY });
    const countsSound = browserName !== 'firefox';
    await openApp(page);
    await startAll(page, ['tea 4m', 'rice 2m']);
    await page.clock.runFor(120_000);
    await expect(page.getByTestId('times-up')).toBeVisible();
    // One ringing timer: the single-timer alert, with no list and no "Stop all".
    await expect(alertRows(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Stop', exact: true })).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Stop all' })).toHaveCount(0);
    // Positive control for the spy: one loop was started for the first ring.
    if (countsSound) await expect.poll(() => loops(page)).toEqual({ starts: 1, stops: 0 });

    await page.clock.runFor(120_000);
    await expect(alertRows(page)).toHaveCount(2);
    await expect(alertRows(page).nth(0)).toContainText('rice');
    await expect(alertRows(page).nth(1)).toContainText('tea');
    expect((await box(alertRows(page).nth(1))).y).toBeGreaterThan(
      (await box(alertRows(page).nth(0))).y,
    );
    // The sound was started once and was not restarted by the join.
    if (countsSound) expect(await loops(page)).toEqual({ starts: 1, stops: 0 });

    await page.getByRole('button', { name: 'Stop rice' }).click();
    await expect(alertRows(page)).toHaveCount(0); // back to the single-timer alert, tea only
    await expect(page.getByTestId('times-up')).toContainText('tea');
    if (countsSound) expect(await loops(page)).toEqual({ starts: 1, stops: 0 }); // tea still rings
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await expect(page.getByTestId('times-up')).toBeHidden();
    if (countsSound) await expect.poll(() => loops(page)).toEqual({ starts: 1, stops: 1 });
    await expect(tiles(page)).toHaveCount(0);
  });

  test('Esc in the alert stops only the row with focus, and Stop all stops the rest', async ({
    page,
  }) => {
    await openApp(page);
    await startAll(page, ['rice 2m', 'tea 4m', 'egg 6m']);
    await page.clock.runFor(360_000);
    await expect(alertRows(page)).toHaveCount(3);
    await page.getByRole('button', { name: 'Stop tea' }).focus();
    await page.keyboard.press('Escape');
    await expect(alertRows(page)).toHaveCount(2);
    await expect(alertRows(page).nth(0)).toContainText('rice');
    await expect(alertRows(page).nth(1)).toContainText('egg');
    await expect(page.getByTestId('times-up')).toBeVisible();

    await page.getByRole('button', { name: 'Stop all' }).click();
    await expect(page.getByTestId('times-up')).toBeHidden();
    await expect(tiles(page)).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1, name: 'Ready' })).toBeVisible();
  });

  test('Esc stops the tile with focus only, and a second Esc straight after stops nothing', async ({
    page,
  }) => {
    await openApp(page);
    await startAll(page, ['tea 4m', 'rice 2m']);
    await page.getByRole('button', { name: 'Pause rice' }).focus();
    await page.keyboard.press('Escape');
    await expect(headings(page)).toHaveText(['tea']);
    await page.keyboard.press('Escape');
    await expect(headings(page)).toHaveText(['tea']);
    // Positive control: once the one-second grace has passed, Esc stops the remaining timer.
    await page.clock.runFor(1000);
    await page.keyboard.press('Escape');
    await expect(tiles(page)).toHaveCount(0);
  });

  test('Space with no tile selected does nothing, and Space in a tile pauses only that tile', async ({
    page,
  }) => {
    await openApp(page);
    await startAll(page, ['tea 4m', 'rice 2m']);
    await page.evaluate('document.activeElement && document.activeElement.blur()');
    await page.keyboard.press('Space');
    await expect(page.getByTestId('paused-badge')).toHaveCount(0);

    // Positive control: the same key inside a tile pauses that tile and no other.
    await tiles(page).nth(1).focus();
    await page.keyboard.press('Space');
    await expect(page.getByTestId('paused-badge')).toHaveCount(1);
    await expect(tiles(page).nth(1).getByTestId('paused-badge')).toBeVisible();
    await expect(tiles(page).nth(0).getByTestId('paused-badge')).toHaveCount(0);
  });

  test('a double click on a card adds one timer, and a click 1.5 s later adds a second', async ({
    page,
  }) => {
    await openApp(page);
    await startTimer(page, 'tea 4m');
    await stopTimer(page, 'tea');
    await showRecents(page);
    // Two clicks on the same element, as a double click is, sent to it directly: the first click adds a tile and
    // moves the recents down the page, so a real pointer's second click would land on a preset chip instead.
    const card = page.getByRole('button', { name: 'Restart tea 4 min' });
    await card.dispatchEvent('click');
    await card.dispatchEvent('click');
    await expect(tiles(page)).toHaveCount(1);

    await page.clock.runFor(1500);
    await showRecents(page);
    await page.getByRole('button', { name: 'Restart tea 4 min' }).click();
    await expect(tiles(page)).toHaveCount(2);
    await expect(headings(page)).toHaveText(['tea', 'tea (2)']);
  });

  test('a real double click on a card adds one timer, though the first click moves the page under the pointer', async ({
    page,
  }, info) => {
    await openApp(page);
    await startTimer(page, 'tea 4m');
    await stopTimer(page, 'tea');
    await showRecents(page);
    const card = page.getByRole('button', { name: 'Restart tea 4 min' });
    const before = await box(card);
    // dblclick() takes the card's coordinates once and sends both clicks there, as a user's hand does. The first click
    // adds a tile, so the recents move down; without the guard the second click lands on a preset chip and starts
    // another timer.
    await card.dblclick();
    await expect(tiles(page)).toHaveCount(1);
    // Positive control (desktop; on a phone the sheet closes): the page did move, so the second click really would
    // have landed on something else.
    if (!isPhone(info.project.name))
      expect((await box(page.getByRole('button', { name: 'Restart tea 4 min' }))).y).not.toBe(
        before.y,
      );
    // Nothing else starts late either.
    await page.clock.runFor(100);
    await expect(tiles(page)).toHaveCount(1);

    await page.clock.runFor(1500);
    await showRecents(page);
    await page.getByRole('button', { name: 'Restart tea 4 min' }).click();
    await expect(tiles(page)).toHaveCount(2);
    await expect(headings(page)).toHaveText(['tea', 'tea (2)']);
  });

  test('two pages that start in the same tick both show both timers, and keep them on reload', async ({
    page,
    context,
  }) => {
    await openApp(page);
    const other = await context.newPage();
    await openApp(other);
    await startTimer(page, 'tea 5m');
    await startTimer(other, 'rice 3m');
    for (const p of [page, other]) {
      await expect(tiles(p)).toHaveCount(2);
      await expect
        .poll(async () => (await headings(p).allTextContents()).sort())
        .toEqual(['rice', 'tea']);
    }
    for (const p of [page, other]) {
      await p.reload();
      await expect(tiles(p)).toHaveCount(2);
      await expect
        .poll(async () => (await headings(p).allTextContents()).sort())
        .toEqual(['rice', 'tea']);
    }
    await other.close();
  });

  test('an old "chronograph.active" timer becomes a tile and moves to "chronograph.timers"', async ({
    page,
  }) => {
    await openApp(page, { seed: activeRunning('tea', 240, 60_000) });
    await expect(headings(page)).toHaveText(['tea']);
    await expect(page.getByTestId('countdown-digits')).toHaveText('1:00');
    // The new key is the positive control for the absent old one: the timer was moved, not lost.
    const stored = await page.evaluate<string | null>(`localStorage.getItem('chronograph.timers')`);
    expect(stored).not.toBeNull();
    expect(JSON.parse(stored as string)).toMatchObject({
      version: 1,
      items: [{ timer: { label: 'tea' } }],
    });
    expect(
      await page.evaluate<string | null>(`localStorage.getItem('chronograph.active')`),
    ).toBeNull();
  });

  test('the title and tab icon follow the next timer to end', async ({ page }) => {
    await openApp(page);
    await startAll(page, ['tea 4m', 'rice 2m']);
    await expect(page).toHaveTitle('2:00 · rice · +1 more · Chronograph');
    await expect.poll(() => href(page)).toMatch(/icons\/favicon-progress-0\.svg$/);

    await page.clock.runFor(30_000);
    await expect(page).toHaveTitle('1:30 · rice · +1 more · Chronograph');
    await expect.poll(() => href(page)).toMatch(/icons\/favicon-progress-2\.svg$/);

    await page.clock.runFor(90_000);
    await expect(page.getByTestId('times-up')).toBeVisible();
    await expect.poll(() => href(page)).toMatch(/icons\/favicon-alert\.svg$/);

    // After rice is stopped the icon follows tea, which is half way (4 of 8), not rice's alert.
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await expect(page.getByTestId('times-up')).toBeHidden();
    await expect(page).toHaveTitle('2:00 · tea · Chronograph');
    await expect.poll(() => href(page)).toMatch(/icons\/favicon-progress-4\.svg$/);
  });

  test('360 x 780: two tiles and the command bar fit the viewport', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await openApp(page);
    await startAll(page, ['tea 4m', 'rice 2m']);
    await expect(tiles(page)).toHaveCount(2);
    const inside = async (locator: Locator): Promise<void> => {
      const b = await box(locator);
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(360);
      expect(b.y + b.height).toBeLessThanOrEqual(780);
    };
    await inside(tiles(page).nth(0));
    await inside(tiles(page).nth(1));
    await inside(bar(page));
  });

  test('360 x 780 with four timers: no sideways scroll, every button at least 44 x 44', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await openApp(page);
    await startAll(page, ['a 4m', 'b 3m', 'c 2m', 'd 1m']);
    await expect(tiles(page)).toHaveCount(4);
    expect(
      await page.evaluate<boolean>(
        'document.documentElement.scrollWidth <= document.documentElement.clientWidth',
      ),
    ).toBe(true);
    const small: string[] = [];
    let seen = 0;
    for (const button of await page.getByRole('button').all()) {
      const b = await button.boundingBox();
      if (b === null) continue;
      seen += 1;
      // 0.01 of slack for sub-pixel layout (Firefox reports 43.999996).
      if (b.width < 43.99 || b.height < 43.99) {
        small.push(
          `${(await button.getAttribute('aria-label')) ?? (await button.innerText())}: ${b.width} x ${b.height}`,
        );
      }
    }
    // Positive control: the loop looked at the four tiles' Pause, Reset and Stop buttons, not at nothing.
    expect(seen).toBeGreaterThanOrEqual(12);
    expect(small).toEqual([]);
  });

  test('three 23:59:59 timers keep every digit inside its tile at 1024 and 1440', async ({
    page,
  }) => {
    await openApp(page);
    await startAll(page, ['a 23h59m59s', 'b 23h59m59s', 'c 23h59m59s']);
    await expect(tiles(page)).toHaveCount(3);
    // The text's own width (a range over it) against the tile's inner edge.
    const overflow = (): Promise<number[]> =>
      page.evaluate<
        number[]
      >(`(() => [...document.querySelectorAll('section[data-timer-id]')].map((tile) => {
        const digits = tile.querySelector('[data-testid="countdown-digits"]');
        const range = document.createRange();
        range.selectNodeContents(digits);
        return range.getBoundingClientRect().right - tile.getBoundingClientRect().right;
      }))()`);
    for (const width of [1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(page.locator('h1#timers-heading')).toHaveText('3 timers');
      const over = await overflow();
      expect(over, `${String(width)} px: digits right edge less tile right edge`).toHaveLength(3);
      for (const px of over) expect(px).toBeLessThanOrEqual(0);
    }
    // Positive control: the measure does flag digits that are too big.
    await page.evaluate(
      `document.querySelector('[data-testid="countdown-digits"]').style.setProperty('font-size', '300px')`,
    );
    expect((await overflow())[0]).toBeGreaterThan(0);
  });
});
