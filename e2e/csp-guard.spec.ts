import { expect, test } from './fixtures';

test('the CSP guard still sees a violation when page script stops propagation', async ({
  page,
  csp,
}) => {
  await page.goto('./');
  await expect(page.getByRole('banner')).toContainText('Chronograph');
  // Page script tries to hide violations: capture listeners on window and document that stop everything.
  await page.evaluate(`(() => {
    const swallow = (event) => { event.stopImmediatePropagation(); event.stopPropagation(); };
    window.addEventListener('securitypolicyviolation', swallow, true);
    document.addEventListener('securitypolicyviolation', swallow, true);
    document.addEventListener('securitypolicyviolation', swallow);
    document.dispatchEvent(new SecurityPolicyViolationEvent('securitypolicyviolation', {
      blockedURI: 'inline', effectiveDirective: 'script-src',
    }));
  })()`);
  await expect.poll(() => csp.length).toBe(1);
  expect(csp[0]).toMatchObject({ directive: 'script-src', blocked: 'inline' });
  csp.length = 0; // expected here, so the automatic teardown check passes
});
