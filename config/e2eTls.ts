import { isAbsolute } from 'node:path';

/** The e2e TLS pair (design 10.1, B29). Read by vite.config.ts (preview.https) and playwright.config.ts (scheme, projects). */
export interface E2eTls {
  readonly certFile: string;
  readonly keyFile: string;
}

const CERT = 'CHRONOGRAPH_E2E_TLS_CERT';
const KEY = 'CHRONOGRAPH_E2E_TLS_KEY';

/**
 * `null` when both variables are unset or empty; `{ certFile, keyFile }` when both are absolute paths.
 * Anything else throws, naming the variables and never their values (fail closed).
 */
export function resolveE2eTls(env: Readonly<Record<string, string | undefined>>): E2eTls | null {
  const certFile = env[CERT] ?? '';
  const keyFile = env[KEY] ?? '';
  if (certFile === '' && keyFile === '') return null;
  if (!isAbsolute(certFile) || !isAbsolute(keyFile)) {
    throw new Error(`${CERT} and ${KEY} must both be set to absolute paths, or both left unset`);
  }
  return { certFile, keyFile };
}
