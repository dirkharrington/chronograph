import { expect, startTimer, test } from './fixtures';

test('installs the service worker at the base scope and the app reloads offline', async ({
  page,
  context,
  baseURL,
  browserName,
}) => {
  test.skip(
    browserName === 'webkit',
    "WebKit applies the CSP's upgrade-insecure-requests to http://localhost, so the service worker script is fetched over https and cannot be answered by the localhostUpgrade route (Playwright does not route service worker script fetches); the worker never installs in this harness. Offline is covered on Chromium and Firefox, and the live site is https.",
  );
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1, name: 'Ready' })).toBeVisible();
  // Precache finished: the toast says so.
  await expect(page.getByTestId('toast-offline-ready')).toHaveText('Ready to work offline');

  // Strings, not functions: e2e is compiled without the DOM lib (tsconfig.node.json).
  const registration = await page.evaluate<{ scope: string; script: string | null }>(`(async () => {
    const reg = await navigator.serviceWorker.ready;
    return { scope: reg.scope, script: reg.active ? reg.active.scriptURL : null };
  })()`);
  expect(registration.scope).toBe(baseURL);
  expect(registration.script).toBe(new URL('sw.js', baseURL).href);

  // Choose a photo background (the default is Plain) so there is a picture to load offline.
  await page.getByRole('button', { name: 'Settings' }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await settings.locator('label[title]').first().click();
  await expect(
    settings.locator('input[name="background"]:not([value="plain"]):checked'),
  ).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(settings).toBeHidden();

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Ready' })).toBeVisible();
  await expect(page.getByTestId('status-offline')).toBeVisible();
  expect(await page.evaluate<boolean>('navigator.serviceWorker.controller !== null')).toBe(true);

  // The background photo came from the precache: its CSS variable holds a URL and the file loads.
  await expect(page.getByTestId('background-photo')).toHaveCount(1);
  const photoUrl: string = await page.evaluate(`(() => {
    const el = document.querySelector('[data-testid="background-photo"]');
    const raw = el.style.getPropertyValue('--bg-image');
    return raw.slice(raw.indexOf('"') + 1, raw.lastIndexOf('"'));
  })()`);
  expect(photoUrl).toContain(new URL(baseURL ?? '', 'http://localhost').pathname);
  const status = await page.evaluate<number>(
    `fetch(${JSON.stringify(photoUrl)}).then((r) => r.status)`,
  );
  expect(status).toBe(200);

  // A sound preview plays from the synth. Allowlist: the only requests the page may make are same-origin images under
  // the base (the lazy thumbnails in the dialog, served by the SW). Anything else, a fetch, XHR, media or another
  // origin, is a violation. Counted at context level so no frame or worker is missed.
  const base = baseURL ?? '';
  const unexpected: string[] = [];
  context.on('request', (request) => {
    const allowed = request.resourceType() === 'image' && request.url().startsWith(base);
    if (!allowed) unexpected.push(`${request.resourceType()} ${request.url()}`);
  });
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Preview Chime' }).click();
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
  // Settled: every image in the dialog has finished loading (no timed wait).
  await expect
    .poll(() =>
      page.evaluate<boolean>('Array.from(document.images).every((image) => image.complete)'),
    )
    .toBe(true);
  // The allowlist is checked against the requests seen once the dialog has settled; a request issued after this
  // point is outside the window. (networkidle is not used: it has already fired and only covers the page.)
  expect(unexpected).toEqual([]);

  // Timers still work offline.
  await page.keyboard.press('Escape');
  await startTimer(page, 'tea 4m');
  await expect(page.getByTestId('countdown-digits')).toBeVisible();
});
