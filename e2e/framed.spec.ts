import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from './fixtures';

function frameHtml(baseURL: string, sandbox: boolean): string {
  const attr = sandbox ? ' sandbox="allow-scripts"' : '';
  return `<!doctype html><title>host</title><iframe title="framed"${attr} src="${baseURL}" width="800" height="600"></iframe>`;
}

/** Once the frame has settled (network idle), nothing asked for a service worker script and none is running. */
async function expectNoServiceWorker(
  page: Page,
  swRequests: readonly string[],
  context: BrowserContext,
) {
  const frames = page.frames().filter((f) => f !== page.mainFrame());
  expect(frames).toHaveLength(1);
  await frames[0]?.waitForLoadState('networkidle');
  expect(swRequests).toEqual([]);
  expect(context.serviceWorkers()).toEqual([]);
}

test.describe('frame guard (design 3.12)', () => {
  test('a framed copy shows only the notice, no command bar, and starts no service worker', async ({
    page,
    context,
    baseURL,
  }) => {
    const url = baseURL ?? '';
    const swRequests: string[] = [];
    context.on('request', (request) => {
      if (/sw\.js|workbox/.test(request.url())) swRequests.push(request.url());
    });

    await page.setContent(frameHtml(url, false));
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

    await expectNoServiceWorker(page, swRequests, context);
  });

  test('a sandboxed frame (opaque origin) still shows the notice once the module requests carry ACAO', async ({
    page,
    context,
    baseURL,
  }) => {
    const url = baseURL ?? '';
    const swRequests: string[] = [];
    context.on('request', (request) => {
      if (/sw\.js|workbox/.test(request.url())) swRequests.push(request.url());
    });
    // Locally `vite preview` sends no CORS header, and a sandboxed frame has an opaque origin, so its module and CSS
    // fetches are cross-origin. GitHub Pages sends `Access-Control-Allow-Origin: *` on every file; emulate that.
    await page.route(`${url}**`, async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        headers: { ...response.headers(), 'access-control-allow-origin': '*' },
      });
    });

    await page.setContent(frameHtml(url, true));
    const frame = page.frameLocator('iframe[title="framed"]');
    await expect(frame.getByTestId('framed-notice')).toBeVisible();
    await expect(frame.getByRole('link', { name: 'Open Chronograph' })).toHaveAttribute(
      'href',
      url,
    );
    await expect(frame.getByRole('form', { name: 'New timer' })).toHaveCount(0);
    await expectNoServiceWorker(page, swRequests, context);
  });
});
