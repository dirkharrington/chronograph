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
 * `test` with an automatic CSP guard. The init script runs in every frame and popup of the context before page
 * script, and listens on `window` in the capture phase, so a page listener that calls `stopImmediatePropagation()`
 * cannot hide an event from it. It keeps its own reference to the binding. If the binding is missing the event is
 * parked in `window.__cspMisses` and the teardown fails the test on it (a miss is recorded, never dropped).
 */
export const test = base.extend<{ csp: CspViolation[]; localhostUpgrade: void }>({
  /**
   * WebKit only. The production CSP has `upgrade-insecure-requests`. WebKit applies it to http://localhost too (Chromium
   * and Firefox exempt it), so every subresource of the vite preview server is requested as https://localhost:4173 and
   * fails the TLS handshake (CI run 49184324338: "Error performing TLS handshake" on the script, style sheet and
   * manifest, so the app never rendered). Real Safari over https is not affected. The CSP is NOT changed. This only
   * answers those upgraded requests from the same plain-http server, with the CORS header the cross-scheme module
   * script needs, so the page still runs under the full CSP and the guard above still sees any violation.
   */
  localhostUpgrade: [
    async ({ context, browserName, baseURL }, use) => {
      if (browserName === 'webkit' && baseURL !== undefined) {
        const origin = new URL(baseURL).origin;
        const upgraded = origin.replace(/^http:/, 'https:');
        await context.route(`${upgraded}/**`, async (route) => {
          const url = route.request().url().replace(upgraded, origin);
          const response = await route.fetch({ url });
          await route.fulfill({
            response,
            headers: { ...response.headers(), 'access-control-allow-origin': '*' },
          });
        });
      }
      await use();
    },
    { auto: true },
  ],
  csp: [
    async ({ context }, use, testInfo) => {
      const violations: CspViolation[] = [];
      await context.exposeBinding('__reportCsp', (_source, violation: CspViolation) => {
        violations.push(violation);
      });
      // A string, not a function: e2e is compiled without the DOM lib (tsconfig.node.json).
      await context.addInitScript({
        content: `(() => {
          const report = window.__reportCsp;
          const misses = [];
          Object.defineProperty(window, '__cspMisses', { get: () => misses.slice() });
          window.addEventListener('securitypolicyviolation', (event) => {
            const detail = { directive: event.effectiveDirective, blocked: event.blockedURI, source: event.sourceFile };
            if (typeof report === 'function') report(detail); else misses.push(detail);
          }, true);
        })();`,
      });
      // Marks the test as guarded, only now that the binding and init script are in place. The reporter in
      // e2e/reporters/csp-guard-reporter.ts fails the run for any test that ran without it.
      testInfo.annotations.push({ type: 'csp-guard', description: 'active' });
      await use(violations);
      const misses: CspViolation[] = [];
      for (const page of context.pages()) {
        for (const frame of page.frames()) {
          try {
            misses.push(...(await frame.evaluate<CspViolation[]>('window.__cspMisses || []')));
          } catch {
            // A frame that is gone or has no script context has nothing to report.
          }
        }
      }
      expect([...violations, ...misses], 'securitypolicyviolation events').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** CI runs on Linux, whose headless user agent has "Linux" (so plain Alt+digit is off). Alt tests pin one of these. */
export const WINDOWS_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0 Safari/537.36';
export const LINUX_FIREFOX_UA =
  'Mozilla/5.0 (X11; Linux x86_64; rv:124.0) Gecko/20100101 Firefox/124.0';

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

/**
 * Axe schedules its own timers inside the page, so the fake clock must be running (it hangs while paused).
 * `disabledRules` is for a browser defect only, with the reason at the call site; it is never a way to hide a finding.
 */
export async function expectNoAxeViolations(
  page: Page,
  disabledRules: readonly string[] = [],
): Promise<void> {
  await page.clock.resume();
  const results = await new AxeBuilder({ page }).disableRules([...disabledRules]).analyze();
  expect(results.violations).toEqual([]);
}

/** On the phone the recents are in a closed sheet; open it. On desktop there is no handle and this does nothing. */
export async function showRecents(page: Page): Promise<void> {
  const handle = page.getByRole('button', { name: /^Recent \(\d+\)$/ });
  if ((await handle.count()) > 0 && (await handle.getAttribute('aria-expanded')) === 'false') {
    await handle.click();
  }
}
