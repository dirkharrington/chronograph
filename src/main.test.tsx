import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// main.tsx is the composition root. Its job here: the theme is on <html> before React's first render (design 3.8).
const seen: { theme: string | null }[] = [];
vi.mock('./app/App', () => ({
  App: () => {
    seen.push({ theme: document.documentElement.getAttribute('data-theme') });
    return null;
  },
}));

beforeEach(() => {
  seen.length = 0;
  document.body.replaceChildren();
  const root = document.createElement('div');
  root.id = 'root';
  document.body.append(root);
  document.documentElement.removeAttribute('data-theme');
  // main.tsx does its work when imported, so each test needs a fresh evaluation of it.
  vi.resetModules();
});

afterEach(() => {
  localStorage.clear();
});

describe('main', () => {
  it('applies the stored theme before the first render', async () => {
    localStorage.setItem('chronograph.settings', JSON.stringify({ theme: 'dark' }));
    await import('./main');
    await vi.waitFor(() => {
      expect(seen.length).toBeGreaterThan(0);
    });
    expect(seen[0]?.theme).toBe('dark');
  });

  it('throws a clear error when #root is missing', async () => {
    document.body.replaceChildren();
    await expect(import('./main')).rejects.toThrow('Missing #root element');
  });
});
