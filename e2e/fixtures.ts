import AxeBuilder from '@axe-core/playwright';
import { expect, test as base, type Page } from '@playwright/test';

/** One fixed instant for every spec (timezone is UTC in playwright.config.ts, so "14:02" is stable). */
export const T0 = Date.parse('2026-03-10T14:00:00.000Z');
/** The paused fake time every test starts at once the app has loaded. */
export const NOW = T0 + 60_000;

interface CspViolation {
  readonly directive: string;
  readonly blocked: string;
  readonly source: string;
}

/**
 * `test` with an automatic CSP guard: every frame of the page reports `securitypolicyviolation` events through a
 * binding, and the test fails afterwards if there was any (design section 10).
 */
export const test = base.extend<{ csp: CspViolation[] }>({
  csp: [
    async ({ page }, use) => {
      const violations: CspViolation[] = [];
      await page.exposeBinding('__reportCsp', (_source, violation: CspViolation) => {
        violations.push(violation);
      });
      // A string, not a function: e2e is compiled without the DOM lib (tsconfig.node.json).
      await page.addInitScript({
        content: `document.addEventListener('securitypolicyviolation', (event) => {
          if (typeof window.__reportCsp === 'function') {
            window.__reportCsp({ directive: event.effectiveDirective, blocked: event.blockedURI, source: event.sourceFile });
          }
        });`,
      });
      await use(violations);
      expect(violations, 'securitypolicyviolation events').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export function isPhone(projectName: string): boolean {
  return projectName === 'phone';
}

interface Seed {
  readonly [key: string]: unknown;
}

export interface OpenOptions {
  /** localStorage values written before the app boots (once per tab). */
  readonly seed?: Seed;
  /** Leave the fake clock running instead of paused at NOW. */
  readonly runClock?: boolean;
}

/** Installs the fake clock, optionally seeds storage, loads the app with `page.goto('./')` and pauses time at NOW. */
export async function openApp(page: Page, options: OpenOptions = {}): Promise<void> {
  await page.clock.install({ time: T0 });
  if (options.seed !== undefined) {
    await page.addInitScript({
      content: `(() => {
        if (sessionStorage.getItem('e2e-seeded') !== null) return;
        sessionStorage.setItem('e2e-seeded', '1');
        const seed = ${JSON.stringify(options.seed)};
        for (const [key, value] of Object.entries(seed)) localStorage.setItem(key, JSON.stringify(value));
      })();`,
    });
  }
  await page.goto('./');
  await expect(page.getByRole('banner')).toContainText('Chronograph');
  if (options.runClock !== true) await page.clock.pauseAt(NOW);
}

/** A persisted running timer that ends `endsInMs` after NOW (negative: already over). */
export function activeRunning(
  label: string | null,
  durationSeconds: number,
  endsInMs: number,
): Seed {
  return {
    'chronograph.active': {
      version: 1,
      timer: { label, durationSeconds },
      state: { status: 'running', endsAtMs: NOW + endsInMs, segmentMs: durationSeconds * 1000 },
    },
  };
}

/** Types `text` into the command bar and presses Enter. */
export async function startTimer(page: Page, text: string): Promise<void> {
  const input = page.getByRole('textbox', { name: 'Set a timer' });
  await input.fill(text);
  await input.press('Enter');
}

/** Axe schedules its own timers inside the page, so the fake clock must be running (it hangs while paused). */
export async function expectNoAxeViolations(page: Page): Promise<void> {
  await page.clock.resume();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
}

/** On the phone the recents are in a closed sheet; open it. On desktop there is no handle and this does nothing. */
export async function showRecents(page: Page): Promise<void> {
  const handle = page.getByRole('button', { name: /^Recent \(\d+\)$/ });
  if ((await handle.count()) > 0 && (await handle.getAttribute('aria-expanded')) === 'false') {
    await handle.click();
  }
}
