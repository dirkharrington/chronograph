import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from './fixtures';

const HOST = '__host.html';
const PROBE = '__probe.html';

/**
 * The host page is served from the app's own origin (a secure context, unlike a page set from a string, which leaves the top
 * page at an opaque about:blank where `navigator.serviceWorker` is undefined and a missing registration proves nothing).
 */
async function serveHost(
  page: Page,
  baseURL: string,
  frameSrc: string,
  sandbox: boolean,
): Promise<void> {
  const attr = sandbox ? ' sandbox="allow-scripts"' : '';
  const html = `<!doctype html><title>host</title><iframe title="framed"${attr} src="${frameSrc}" width="800" height="600"></iframe>`;
  await page.route(`${baseURL}${HOST}`, (route) =>
    route.fulfill({ contentType: 'text/html', body: html }),
  );
}

function watchServiceWorkerRequests(context: BrowserContext): string[] {
  const urls: string[] = [];
  context.on('request', (request) => {
    if (/sw\.js|workbox/.test(request.url())) urls.push(request.url());
  });
  return urls;
}

/** The single child frame, once it has settled (network idle). */
async function settledChild(page: Page) {
  await expect.poll(() => page.frames().length).toBe(2);
  const child = page.frames().find((f) => f !== page.mainFrame());
  if (child === undefined) throw new Error('no child frame');
  await child.waitForLoadState('networkidle');
  return child;
}

test.describe('frame guard (design 3.12)', () => {
  test.beforeEach(({ browserName }) => {
    test.skip(
      browserName !== 'chromium',
      'BrowserContext.serviceWorkers() is documented as Chromium-only, and these tests assert on it',
    );
  });

  test('a framed copy shows only the notice, no command bar, and starts no service worker', async ({
    page,
    context,
    baseURL,
  }) => {
    const url = baseURL ?? '';
    const swRequests = watchServiceWorkerRequests(context);
    await serveHost(page, url, url, false);
    await page.goto(`./${HOST}`);

    const frame = page.frameLocator('iframe[title="framed"]');
    const notice = frame.getByTestId('framed-notice');
    await expect(notice).toBeVisible();
    await expect(notice.getByRole('heading', { level: 1, name: 'Chronograph' })).toBeVisible();
    await expect(notice).toContainText("Chronograph can't run inside another page.");
    const link = notice.getByRole('link', { name: 'Open Chronograph' });
    await expect(link).toHaveAttribute('href', url);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(frame.getByRole('form', { name: 'New timer' })).toHaveCount(0);
    await expect(frame.getByRole('textbox')).toHaveCount(0);

    // Positive controls: the frame could have registered a worker (secure context, API present), and did not.
    const child = await settledChild(page);
    expect(await child.evaluate<boolean>('isSecureContext')).toBe(true);
    expect(await child.evaluate<boolean>("'serviceWorker' in navigator")).toBe(true);
    expect(
      await child.evaluate<number>(
        'navigator.serviceWorker.getRegistrations().then((r) => r.length)',
      ),
    ).toBe(0);
    expect(swRequests).toEqual([]);
    expect(context.serviceWorkers()).toEqual([]);
  });

  test('the harness does see a service worker registered from a frame (negative control)', async ({
    page,
    context,
    baseURL,
  }) => {
    const url = baseURL ?? '';
    const swRequests = watchServiceWorkerRequests(context);
    // A framed page with no guard that registers the app's worker: the checks above must be able to catch this.
    await page.route(`${url}${PROBE}`, (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: "<!doctype html><title>probe</title><script>navigator.serviceWorker.register('sw.js');</script>",
      }),
    );
    await serveHost(page, url, `${url}${PROBE}`, false);
    await page.goto(`./${HOST}`);

    await expect.poll(() => swRequests.length).toBeGreaterThan(0);
    await expect.poll(() => context.serviceWorkers().length).toBe(1);
    const child = await settledChild(page);
    expect(await child.evaluate<string>('navigator.serviceWorker.ready.then((r) => r.scope)')).toBe(
      url,
    );
  });

  test('a sandboxed frame (opaque origin) still shows the notice once the module requests carry ACAO', async ({
    page,
    context,
    baseURL,
  }) => {
    const url = baseURL ?? '';
    const swRequests = watchServiceWorkerRequests(context);
    // Locally `vite preview` sends no CORS header, and a sandboxed frame has an opaque origin, so its module and CSS
    // fetches are cross-origin. GitHub Pages sends `Access-Control-Allow-Origin: *` on every file; emulate that.
    // Registered first, so the host route below (registered later) wins for the host page.
    await page.route(`${url}**`, async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        headers: { ...response.headers(), 'access-control-allow-origin': '*' },
      });
    });
    await serveHost(page, url, url, true);
    await page.goto(`./${HOST}`);

    const frame = page.frameLocator('iframe[title="framed"]');
    await expect(frame.getByTestId('framed-notice')).toBeVisible();
    await expect(frame.getByRole('link', { name: 'Open Chronograph' })).toHaveAttribute(
      'href',
      url,
    );
    await expect(frame.getByRole('form', { name: 'New timer' })).toHaveCount(0);

    await settledChild(page);
    expect(swRequests).toEqual([]);
    expect(context.serviceWorkers()).toEqual([]);
  });
});
