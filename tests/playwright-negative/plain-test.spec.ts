// Negative control: deliberately uses Playwright's plain `test`, which has no CSP guard. The reporter must fail the run.
import { test } from '@playwright/test';

test('NEGATIVE-CONTROL unguarded plain test', () => {});
test.skip('NEGATIVE-CONTROL skipped plain test is not listed', () => {});
