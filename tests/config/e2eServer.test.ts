import { describe, expect, it } from 'vitest';
import { resolveE2eServerCommand } from '../../config/e2eServer';

const BUILD_AND_PREVIEW = 'npm run build && npm run preview -- --strictPort';

describe('resolveE2eServerCommand', () => {
  it('builds then previews when PREBUILT is unset', () => {
    expect(resolveE2eServerCommand({}, () => true)).toBe(BUILD_AND_PREVIEW);
  });

  it('builds then previews when PREBUILT is not exactly 1', () => {
    expect(resolveE2eServerCommand({ CHRONOGRAPH_E2E_PREBUILT: '0' }, () => true)).toBe(BUILD_AND_PREVIEW);
  });

  it('only previews when PREBUILT=1 and the build exists', () => {
    expect(resolveE2eServerCommand({ CHRONOGRAPH_E2E_PREBUILT: '1' }, () => true)).toBe(
      'npm run preview -- --strictPort',
    );
  });

  it('fails clearly when PREBUILT=1 and dist/index.html is missing', () => {
    expect(() => resolveE2eServerCommand({ CHRONOGRAPH_E2E_PREBUILT: '1' }, () => false)).toThrow(
      /CHRONOGRAPH_E2E_PREBUILT=1 but dist\/index\.html is missing/,
    );
  });

  it('checks the real filesystem by default', () => {
    expect(() => resolveE2eServerCommand({ CHRONOGRAPH_E2E_PREBUILT: '1' }, undefined, 'no/such/index.html')).toThrow(
      /no\/such\/index\.html is missing/,
    );
  });
});
