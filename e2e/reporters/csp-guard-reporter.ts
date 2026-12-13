import type { FullResult, Reporter, Suite, TestCase } from '@playwright/test/reporter';

/** The annotation e2e/fixtures.ts adds once the CSP guard is installed for a test. */
export const GUARD_ANNOTATION = { type: 'csp-guard', description: 'active' } as const;

/** Tests that ran (not skipped) without the guard annotation, as "project > file > title" lines. */
export function findUnguarded(tests: readonly TestCase[]): string[] {
  return tests
    .filter((t) => t.results.length > 0 && t.outcome() !== 'skipped')
    .filter(
      (t) =>
        !t.annotations.some(
          (a) => a.type === GUARD_ANNOTATION.type && a.description === GUARD_ANNOTATION.description,
        ),
    )
    .map(
      (t) =>
        `${t.parent.project()?.name ?? '(no project)'} > ${t.titlePath().slice(2).join(' > ')}`,
    );
}

/**
 * Runtime second layer behind the lint bans: a spec that got plain Playwright `test` (by any route) never gets the
 * guard annotation, so the whole run fails here. `test.annotations` is that of the last attempt, so retries and
 * every project are covered.
 */
export default class CspGuardReporter implements Reporter {
  private suite: Suite | undefined;

  onBegin(_config: unknown, suite: Suite): void {
    this.suite = suite;
  }

  onEnd(): Promise<{ status: FullResult['status'] } | undefined> | undefined {
    const offenders = findUnguarded(this.suite?.allTests() ?? []);
    if (offenders.length === 0) return undefined;
    process.stderr.write(
      `\nCSP guard missing: ${offenders.length} test(s) ran without the guard from e2e/fixtures.ts. ` +
        `Import { test } from './fixtures' instead of @playwright/test:\n` +
        offenders.map((o) => `  - ${o}\n`).join(''),
    );
    return Promise.resolve({ status: 'failed' });
  }

  printsToStdio(): boolean {
    return false;
  }
}
