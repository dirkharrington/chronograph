/// <reference types="node" />
import type { TestCase } from '@playwright/test/reporter';
import { describe, expect, it, vi } from 'vitest';
import CspGuardReporter, { findUnguarded } from '../../e2e/reporters/csp-guard-reporter';

const guard = { type: 'csp-guard', description: 'active' };

function fakeTest(
  title: string,
  opts: {
    outcome?: string;
    annotations?: object[];
    results?: number;
    project?: string | null;
  } = {},
): TestCase {
  const project = opts.project === undefined ? 'desktop' : opts.project;
  return {
    results: Array.from({ length: opts.results ?? 1 }),
    outcome: () => opts.outcome ?? 'expected',
    annotations: opts.annotations ?? [],
    parent: { project: () => (project === null ? undefined : { name: project }) },
    titlePath: () => ['', project ?? '', 'file.spec.ts', title],
  } as unknown as TestCase;
}

describe('findUnguarded', () => {
  it('lists ran tests without the annotation, per project, and ignores guarded, skipped and unrun ones', () => {
    const tests = [
      fakeTest('guarded', { annotations: [guard] }),
      fakeTest('plain'),
      fakeTest('plain on phone', { project: 'phone' }),
      fakeTest('wrong description', { annotations: [{ type: 'csp-guard', description: 'off' }] }),
      fakeTest('wrong type', { annotations: [{ type: 'other', description: 'active' }] }),
      fakeTest('skipped', { outcome: 'skipped' }),
      fakeTest('never ran', { results: 0 }),
      fakeTest('no project', { project: null }),
    ];
    expect(findUnguarded(tests)).toEqual([
      'desktop > file.spec.ts > plain',
      'phone > file.spec.ts > plain on phone',
      'desktop > file.spec.ts > wrong description',
      'desktop > file.spec.ts > wrong type',
      '(no project) > file.spec.ts > no project',
    ]);
  });
});

describe('CspGuardReporter', () => {
  const suiteOf = (tests: TestCase[]) => ({ allTests: () => tests }) as never;

  it('passes silently when every test is guarded, and when no suite was seen', () => {
    const write = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
    const reporter = new CspGuardReporter();
    expect(reporter.onEnd()).toBeUndefined();
    reporter.onBegin(undefined, suiteOf([fakeTest('ok', { annotations: [guard] })]));
    expect(reporter.onEnd()).toBeUndefined();
    expect(write).not.toHaveBeenCalled();
    expect(reporter.printsToStdio()).toBe(false);
    write.mockRestore();
  });

  it('fails the run and names the offenders', async () => {
    const write = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
    const reporter = new CspGuardReporter();
    reporter.onBegin(undefined, suiteOf([fakeTest('plain')]));
    await expect(reporter.onEnd()).resolves.toEqual({ status: 'failed' });
    expect(String(write.mock.calls[0]?.[0])).toContain('desktop > file.spec.ts > plain');
    write.mockRestore();
  });
});
