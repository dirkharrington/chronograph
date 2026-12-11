/** The one build-time base path (design 6.1, ADR 0005). Read by vite.config.ts and playwright.config.ts. */
export const DEFAULT_BASE = '/chronograph/';

const VALID_BASE = /^\/(?:[A-Za-z0-9_-][A-Za-z0-9._-]*\/)*$/;

/** CHRONOGRAPH_BASE when set and not empty, else DEFAULT_BASE. Throws unless it starts and ends with `/` and has safe segments. */
export function resolveBase(env: Readonly<Record<string, string | undefined>>): string {
  const value = env['CHRONOGRAPH_BASE'];
  const base = value === undefined || value === '' ? DEFAULT_BASE : value;
  if (!VALID_BASE.test(base)) {
    throw new Error(`Invalid CHRONOGRAPH_BASE ${JSON.stringify(base)}: expected a path like /name/ or /`);
  }
  return base;
}
