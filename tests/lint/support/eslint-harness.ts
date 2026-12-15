/// <reference types="node" />
import { ESLint } from 'eslint';
import { beforeAll, vi } from 'vitest';

export const eslint = new ESLint({ cwd: `${import.meta.dirname}/../../..` });

/**
 * Cause of the flaky failures: the first lintText per file pays ESLint's one-off start-up (config load, then the
 * typed-lint TypeScript program, several seconds), and the default 5 s test timeout is too tight when other
 * suites share the CPU. Each test file calls setupEslintHarness() once: it warms the shared ESLint instance in
 * beforeAll and gives every test in that file a generous timeout. The timeout is a hang guard, not a speed assertion.
 */
const FILE_TIMEOUT_MS = 60_000;

export function setupEslintHarness(): void {
  vi.setConfig({ testTimeout: FILE_TIMEOUT_MS, hookTimeout: FILE_TIMEOUT_MS });
  beforeAll(async () => {
    await eslint.lintText('export const warm = 1;\n', { filePath: 'src/theme/theme.ts' });
  });
}

export async function ruleIds(code: string, filePath: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).map((m) => m.ruleId ?? 'fatal');
}

/** Messages from the syntax bans only; undeclared names in a snippet add unrelated noise. */
export async function messages(code: string, filePath: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? [])
    .filter((m) => m.ruleId === 'no-restricted-syntax' || m.ruleId === null)
    .map((m) => m.message);
}

export const SET_ATTR = /setAttribute with srcdoc or an on\* name/;
