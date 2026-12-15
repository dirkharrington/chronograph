import { existsSync } from 'node:fs';

const PREBUILT = 'CHRONOGRAPH_E2E_PREBUILT';
const PREVIEW = 'npm run preview -- --strictPort';

/**
 * The command Playwright's webServer runs. Default: build then preview. With CHRONOGRAPH_E2E_PREBUILT=1 (CI, which has
 * already built): preview only, and it throws if dist/index.html is missing so a skipped build can't serve nothing.
 */
export function resolveE2eServerCommand(
  env: Readonly<Record<string, string | undefined>>,
  fileExists: (path: string) => boolean = existsSync,
  indexPath = 'dist/index.html',
): string {
  if (env[PREBUILT] !== '1') return `npm run build && ${PREVIEW}`;
  if (!fileExists(indexPath)) {
    throw new Error(`${PREBUILT}=1 but ${indexPath} is missing; run "npm run build" first`);
  }
  return PREVIEW;
}
