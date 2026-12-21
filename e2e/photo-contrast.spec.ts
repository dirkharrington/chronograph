import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, NOW, openApp, showRecents, startTimer, test } from './fixtures';
import type { Page } from '@playwright/test';

interface Photo {
  readonly id: string;
  readonly tone: 'light' | 'dark';
}
const manifest = JSON.parse(
  readFileSync(new URL('../src/assets/manifest.json', import.meta.url), 'utf8'),
) as { backgrounds: Photo[] };
const PHOTOS = manifest.backgrounds;

const toLinear = (c: number): number => {
  const v = c / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const lum = (r: number, g: number, b: number): number =>
  0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);

/** Contrast of white text against the brightest 5% of the pixels (by luminance) in the screenshot region. */
async function worstRatio(page: Page, selector: string): Promise<number> {
  // The fixed photo layers only cover the viewport: a screenshot region reaching past it picks up the light
  // page background and silently inflates the luminance. Fail loudly instead of letting Playwright scroll.
  await page.locator(selector).scrollIntoViewIfNeeded();
  const box = await page.locator(selector).boundingBox();
  const viewport = page.viewportSize();
  expect(box && viewport, `${selector} has a box and the page a viewport`).toBeTruthy();
  expect(
    box!.y >= 0 &&
      box!.x >= 0 &&
      box!.y + box!.height <= viewport!.height &&
      box!.x + box!.width <= viewport!.width,
    `${selector} must sit fully inside the viewport (box ${JSON.stringify(box)}, viewport ${JSON.stringify(viewport)})`,
  ).toBe(true);
  // Text is hidden so only photo + scrim remain; the region is the element's box (Playwright clips to it).
  // CSSOM writes (not a style attribute or injected sheet) so the app's CSP stays satisfied.
  await page.evaluate(
    `document.querySelector(${JSON.stringify(selector)}).style.setProperty('color', 'transparent')`,
  );
  const png = await page.locator(selector).screenshot();
  await page.evaluate(
    `document.querySelector(${JSON.stringify(selector)}).style.removeProperty('color')`,
  );
  // The app's CSP blocks data: images, so decode in a throwaway about:blank page of the same context;
  // the luminance maths runs there too so only one number crosses back to Node.
  const scratch = await page.context().newPage();
  const brightest = await scratch.evaluate<number>(`(async () => {
    const img = new Image();
    img.src = 'data:image/png;base64,${png.toString('base64')}';
    await img.decode();
    const canvas = new OffscreenCanvas(img.width, img.height);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, img.width, img.height).data;
    const toLinear = (c) => {
      const v = c / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    const lums = [];
    for (let i = 0; i < data.length; i += 4)
      lums.push(0.2126 * toLinear(data[i]) + 0.7152 * toLinear(data[i + 1]) + 0.0722 * toLinear(data[i + 2]));
    lums.sort((a, b) => b - a);
    const top = lums.slice(0, Math.max(1, Math.ceil(lums.length * 0.05)));
    return top.reduce((a, b) => a + b, 0) / top.length;
  })()`);
  await scratch.close();
  return 1.05 / (brightest + 0.05);
}

test.describe('text on photo backgrounds', () => {
  test.beforeEach(() => {
    test.skip(
      test.info().project.name !== 'desktop',
      'colour check is layout-independent; desktop only',
    );
  });
  for (const photo of PHOTOS) {
    for (const theme of ['light', 'dark'] as const) {
      test(`${photo.id} (${photo.tone}) in the ${theme} theme`, async ({ page }) => {
        // Reduced motion removes the layer fade-in and hides the outgoing layer, so the pixels sampled are the settled
        // photo and not a mid-fade frame.
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await openApp(page, {
          seed: {
            'chronograph.settings': {
              version: 1,
              soundId: 'chime',
              volume: 70,
              backgroundId: photo.id,
              theme,
              notificationsEnabled: false,
            },
            // One pinned card (the same timer is started below, so it stays the only card).
            'chronograph.pins': {
              version: 1,
              items: [
                { id: '10000000-1e2f-4a3b-8c9d-0e1f2a3b4c5d', label: 'tea', durationSeconds: 300 },
              ],
            },
          },
        });
        await expect(page.getByTestId('background-photo')).toBeVisible();
        // Let the decoded photo paint before sampling.
        await page.waitForFunction(
          `getComputedStyle(document.querySelector('[data-testid="background-photo"]')).backgroundImage !== 'none'`,
        );
        await page.evaluate('document.fonts.ready');
        await page.waitForTimeout(300);

        const onPhoto = await page.evaluate<string>(`(() => {
          const probe = document.createElement('span');
          probe.style.color = getComputedStyle(document.documentElement).getPropertyValue('--color-text-on-photo').trim();
          document.body.append(probe);
          const value = getComputedStyle(probe).color;
          probe.remove();
          return value;
        })()`);
        // A running timer shows the digits at full strength (idle and paused dim them to the muted on-photo colour).
        await startTimer(page, 'tea 5m');
        await expect(page.getByTestId('countdown-digits')).toHaveText('5:00');
        const label = page.locator('#timer-label');
        const digits = page.getByTestId('countdown-digits');
        await expect(page.getByRole('button', { name: 'Unpin tea, 5 min' })).toBeVisible();
        const recent = page.locator('#recents-heading');
        const name = page.locator('header span').first();
        for (const el of [label, digits, recent, name])
          await expect(el).toHaveCSS('color', onPhoto);

        const ratios = {
          label: await worstRatio(page, '#timer-label'),
          digits: await worstRatio(page, '[data-testid="countdown-digits"]'),
          recent: await worstRatio(page, '#recents-heading'),
        };
        test.info().annotations.push({
          type: 'ratios',
          description: `label ${ratios.label.toFixed(2)}, digits ${ratios.digits.toFixed(2)}, recent ${ratios.recent.toFixed(2)}`,
        });
        // WCAG AA minimums: 3:1 for large text (the label at --font-size-xl and the digits), 4.5:1 for the recents
        // heading: --font-size-lg (20 px) at weight 600 is under 24 px and not bold (700), so it is not large.
        expect(ratios.label, 'label >= 3').toBeGreaterThanOrEqual(3);
        expect(ratios.digits, 'digits >= 3').toBeGreaterThanOrEqual(3);
        expect(ratios.recent, 'recent >= 4.5').toBeGreaterThanOrEqual(4.5);
      });
    }
  }

  // B16k: four tiles. Each tile's heading and digits against the photo behind them, in both themes.
  for (const photo of PHOTOS) {
    for (const theme of ['light', 'dark'] as const) {
      test(`four tiles on ${photo.id} (${photo.tone}) in the ${theme} theme`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await openApp(page, {
          seed: {
            'chronograph.settings': {
              version: 1,
              soundId: 'chime',
              volume: 70,
              backgroundId: photo.id,
              theme,
              notificationsEnabled: false,
            },
          },
        });
        await expect(page.getByTestId('background-photo')).toBeVisible();
        await page.waitForFunction(
          `getComputedStyle(document.querySelector('[data-testid="background-photo"]')).backgroundImage !== 'none'`,
        );
        for (const spec of ['tea 5m', 'rice 4m', 'egg 6m', 'soup 3m']) await startTimer(page, spec);
        await expect(page.locator('section[data-timer-id]')).toHaveCount(4);
        await page.evaluate('document.fonts.ready');
        await page.waitForTimeout(300);
        const ratios: number[] = [];
        for (const n of [1, 2, 3, 4]) {
          const tile = `section[data-timer-id]:nth-of-type(${String(n)})`;
          ratios.push(
            await worstRatio(page, `${tile} h2`),
            await worstRatio(page, `${tile} [data-testid="countdown-digits"]`),
          );
        }
        test
          .info()
          .annotations.push({
            type: 'ratios',
            description: ratios.map((r) => r.toFixed(2)).join(', '),
          });
        for (const ratio of ratios) expect(ratio, 'tile text >= 3').toBeGreaterThanOrEqual(3);
      });
    }
  }

  test("the Clear button keeps the cards' opaque surface and text colour on a photo", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page, {
      seed: {
        'chronograph.settings': {
          version: 1,
          soundId: 'chime',
          volume: 70,
          backgroundId: 'mavora-lake',
          theme: 'light',
          notificationsEnabled: false,
        },
      },
    });
    await startTimer(page, 'tea 4m');
    await showRecents(page);
    await expect(page.getByTestId('background-photo')).toBeVisible();
    const [clearText, clearBg, cardText, cardBg] = await page.evaluate<string[]>(`(() => {
      const css = (el) => getComputedStyle(el);
      const clear = document.getElementById('clear-recents');
      const card = document.querySelector('[data-testid="recent-card"]');
      return [css(clear).color, css(clear).backgroundColor, css(card.querySelector('button')).color, css(card).backgroundColor];
    })()`);
    expect(clearText).toBe(cardText);
    expect(clearBg).toBe(cardBg);
  });

  test('in focus view the digits read on a photo and the Leave button keeps the Settings button look', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page, {
      seed: {
        'chronograph.settings': {
          version: 1,
          soundId: 'chime',
          volume: 70,
          backgroundId: 'mavora-lake',
          theme: 'light',
          notificationsEnabled: false,
        },
      },
    });
    await expect(page.getByTestId('background-photo')).toBeVisible();
    await startTimer(page, 'tea 5m');
    const [settingsText, settingsBg] = await page.evaluate<string[]>(`(() => {
      const css = getComputedStyle(document.querySelector('header button[aria-haspopup="dialog"]'));
      return [css.color, css.backgroundColor];
    })()`);
    await page.getByRole('button', { name: 'Focus view' }).click();
    await expect(page.getByRole('button', { name: 'Leave focus view' })).toBeVisible();
    await page.evaluate('document.fonts.ready');
    // Real time, since the fake clock is paused; gives the layout a moment to paint before sampling.
    await page.waitForTimeout(300);
    const [leaveText, leaveBg] = await page.evaluate<string[]>(`(() => {
      const css = getComputedStyle(document.querySelector('[data-testid="focus-view-leave"]'));
      return [css.color, css.backgroundColor];
    })()`);
    expect(leaveText).toBe(settingsText);
    expect(leaveBg).toBe(settingsBg);
    const digits = await worstRatio(page, '[data-testid="countdown-digits"]');
    expect(digits, 'focus digits >= 3').toBeGreaterThanOrEqual(3);
  });

  test('has no axe violations (other than contrast, measured above) on a photo in the light theme', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page, {
      seed: {
        'chronograph.settings': {
          version: 1,
          soundId: 'chime',
          volume: 70,
          backgroundId: 'mavora-lake',
          theme: 'light',
          notificationsEnabled: false,
        },
      },
    });
    await expect(page.getByTestId('background-photo')).toBeVisible();
    // axe leaves position:fixed layers out of its background stack, so it would measure the text against the plain
    // page colour. color-contrast on photos is covered by the pixel measurements above; every other rule runs here.
    await page.clock.resume();
    const results = await new AxeBuilder({ page }).disableRules(['color-contrast']).analyze();
    expect(results.violations).toEqual([]);
  });

  test('has no axe violations on a photo in the light theme with a running timer and Clear label', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page, {
      seed: {
        'chronograph.settings': {
          version: 1,
          soundId: 'chime',
          volume: 70,
          backgroundId: 'mavora-lake',
          theme: 'light',
          notificationsEnabled: false,
        },
      },
    });
    await expect(page.getByTestId('background-photo')).toBeVisible();
    await startTimer(page, 'tea 4m');
    await expect(page.getByRole('button', { name: 'Clear label tea' })).toBeVisible();
    await page.clock.resume();
    const results = await new AxeBuilder({ page }).disableRules(['color-contrast']).analyze();
    expect(results.violations).toEqual([]);
  });

  test('has no axe violations on a photo with a running timer and Drain down', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page, {
      seed: {
        'chronograph.settings': {
          version: 1,
          soundId: 'chime',
          volume: 70,
          backgroundId: 'mavora-lake',
          theme: 'light',
          notificationsEnabled: false,
        },
        'chronograph.display': { version: 1, progressDirection: 'drain', rotation: null },
      },
    });
    await expect(page.getByTestId('background-photo')).toBeVisible();
    await startTimer(page, 'tea 4m');
    await expect(page.getByRole('progressbar', { name: 'Remaining' })).toBeVisible();
    await page.clock.resume();
    const results = await new AxeBuilder({ page }).disableRules(['color-contrast']).analyze();
    expect(results.violations).toEqual([]);
  });

  // B18: a light photo fading into a dark one. Both layers are opaque, so the worst case is the mix at 50%.
  const lightIndex = PHOTOS.findIndex(
    (p, i) => p.tone === 'light' && PHOTOS[(i + 1) % PHOTOS.length]?.tone === 'dark',
  );
  for (const theme of ['light', 'dark'] as const) {
    test(`mid-crossfade from a light to a dark photo keeps text contrast (${theme} theme)`, async ({
      page,
    }) => {
      expect(
        lightIndex,
        'the manifest has a light photo followed by a dark one',
      ).toBeGreaterThanOrEqual(0);
      const from = PHOTOS[lightIndex] as Photo;
      const to = PHOTOS[(lightIndex + 1) % PHOTOS.length] as Photo;
      await openApp(page, {
        seed: {
          'chronograph.settings': {
            version: 1,
            soundId: 'chime',
            volume: 70,
            backgroundId: from.id,
            theme,
            notificationsEnabled: false,
          },
          'chronograph.display': {
            version: 1,
            progressDirection: 'fill',
            rotation: { intervalMinutes: 5, anchorAtMs: NOW, startBackgroundId: from.id },
          },
        },
      });
      await expect(page.getByTestId('background-photo')).toHaveAttribute(
        'data-background-id',
        from.id,
      );
      await startTimer(page, 'tea 30m');
      await expect(page.getByTestId('countdown-digits')).toHaveText('30:00');
      await page.evaluate('document.fonts.ready');
      await page.waitForTimeout(700); // let the first photo's own entry fade finish
      await page.clock.runFor(5 * 60_000);
      await expect(page.getByTestId('background-photo')).toHaveAttribute(
        'data-background-id',
        to.id,
      );
      // Freeze every animation halfway (linear, so 300 ms of 600 ms is exactly 50% opacity).
      await page.evaluate(`document.getAnimations().forEach((a) => {
        a.pause();
        a.effect.setKeyframes(a.effect.getKeyframes().map((k) => ({ ...k, easing: 'linear' })));
        a.currentTime = a.effect.getComputedTiming().duration / 2;
      })`);
      const opacity = await page.evaluate<number>(
        `Number(getComputedStyle(document.querySelector('[data-testid="background-photo"]').parentElement).opacity)`,
      );
      expect(opacity).toBeGreaterThan(0.4);
      expect(opacity).toBeLessThan(0.6);
      expect(
        await page.evaluate<number>(
          `document.querySelector('[data-testid="background"]').children.length`,
        ),
      ).toBe(2);

      const ratios = {
        label: await worstRatio(page, '#timer-label'),
        digits: await worstRatio(page, '[data-testid="countdown-digits"]'),
        recent: await worstRatio(page, '#recents-heading'),
      };
      test.info().annotations.push({
        type: 'ratios',
        description: `label ${ratios.label.toFixed(2)}, digits ${ratios.digits.toFixed(2)}, recent ${ratios.recent.toFixed(2)}`,
      });
      expect(ratios.label, 'label >= 3').toBeGreaterThanOrEqual(3);
      expect(ratios.digits, 'digits >= 3').toBeGreaterThanOrEqual(3);
      expect(ratios.recent, 'recent >= 4.5').toBeGreaterThanOrEqual(4.5);
    });
  }

  test('has no axe violations on a photo with custom preset chips, one with a 40-character label', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page, {
      seed: {
        'chronograph.settings': {
          version: 1,
          soundId: 'chime',
          volume: 70,
          backgroundId: 'mavora-lake',
          theme: 'light',
          notificationsEnabled: false,
        },
        'chronograph.presets': {
          version: 1,
          items: [
            { id: '20000000-1e2f-4a3b-8c9d-0e1f2a3b4c5d', label: 'tea', durationSeconds: 240 },
            {
              id: '20000001-1e2f-4a3b-8c9d-0e1f2a3b4c5d',
              label: 'abcdefghij'.repeat(4),
              durationSeconds: 3000,
            },
          ],
        },
      },
    });
    await expect(page.getByTestId('background-photo')).toBeVisible();
    await expect(page.getByRole('button', { name: 'tea \u00B7 4 min' })).toBeVisible();
    await page.clock.resume();
    const results = await new AxeBuilder({ page }).disableRules(['color-contrast']).analyze();
    expect(results.violations).toEqual([]);
  });

  test('the Sound check notice text is readable on a photo and axe-clean', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page, {
      seed: {
        'chronograph.settings': {
          version: 1,
          soundId: 'chime',
          volume: 0,
          backgroundId: 'mavora-lake',
          theme: 'light',
          notificationsEnabled: false,
        },
      },
    });
    await startTimer(page, 'tea 4m');
    await page.clock.runFor(1000);
    const box = page.getByTestId('sound-check-notice');
    await expect(box).toBeVisible();
    // The notice is opaque, so its text is measured against its own surface, not the photo.
    const [fg, bg] = await page.evaluate<string[]>(`(() => {
      const el = document.querySelector('[data-testid="sound-check-notice"]');
      const style = getComputedStyle(el);
      return [style.color, style.backgroundColor];
    })()`);
    const rgb = (c: string): number[] => (c.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map(Number);
    const l = (c: string): number => lum(...(rgb(c) as [number, number, number]));
    const [hi, lo] = [
      Math.max(l(fg as string), l(bg as string)),
      Math.min(l(fg as string), l(bg as string)),
    ];
    expect((hi + 0.05) / (lo + 0.05)).toBeGreaterThanOrEqual(4.5);
    await page.clock.resume();
    const results = await new AxeBuilder({ page }).disableRules(['color-contrast']).analyze();
    expect(results.violations).toEqual([]);
  });
});
