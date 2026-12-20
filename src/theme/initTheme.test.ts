import { initTheme } from './initTheme';

function run(getItem: (key: string) => string | null, prefersDark = false) {
  // A detached root, so the test never touches the real document element.
  const root = document.createElement('html');
  const theme = initTheme({ getItem, prefersDark: () => prefersDark, root });
  return { theme, root };
}
const stored = (value: unknown) => () => JSON.stringify(value);

describe('initTheme', () => {
  it('applies a stored explicit theme regardless of the system', () => {
    const { theme, root } = run(stored({ version: 1, theme: 'dark' }), false);
    expect(theme).toBe('dark');
    expect(root.dataset.theme).toBe('dark');
    expect(root.style.colorScheme).toBe('dark');
  });

  it('reads the right key', () => {
    const keys: string[] = [];
    run((key) => {
      keys.push(key);
      return null;
    });
    expect(keys).toEqual(['chronograph.settings']);
  });

  it('ignores a stored string over 65 536 chars, but reads one at the limit', () => {
    const json = '{"theme":"dark"}';
    // Space padding keeps the JSON valid, so only the length can decide the result.
    const padded = (length: number) => json + ' '.repeat(length - json.length);
    expect(run(() => padded(65_537), false).theme).toBe('light');
    expect(run(() => padded(65_536), false).theme).toBe('dark');
  });

  it('follows the system when the setting is system', () => {
    expect(run(stored({ theme: 'system' }), true).theme).toBe('dark');
    expect(run(stored({ theme: 'system' }), false).theme).toBe('light');
  });

  it('follows the system when nothing is stored', () => {
    expect(run(() => null, true).theme).toBe('dark');
  });

  it.each([
    ['unknown theme', stored({ theme: 'sepia' })],
    ['missing theme', stored({ version: 1 })],
    ['non-object JSON', stored(42)],
    ['null JSON', () => 'null'],
    ['invalid JSON', () => '{nope'],
    [
      'blocked storage',
      () => {
        throw new DOMException('denied', 'SecurityError');
      },
    ],
  ])('falls back to system for %s', (_name, getItem) => {
    expect(run(getItem, true).theme).toBe('dark');
    expect(run(getItem, false).theme).toBe('light');
  });
});
