import { fireEvent, render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHarness } from '../../test/fakes/services';
import {
  activeKey,
  displayKey,
  pinsKey,
  presetsKey,
  recentsKey,
  settingsKey,
  timersKey,
} from '../../storage/keys';
import { ErrorBoundary } from './ErrorBoundary';

afterEach(() => vi.restoreAllMocks());

function Boom(): never {
  throw new Error('secret-internal-detail at /src/secret/file.ts:12');
}

describe('ErrorBoundary', () => {
  it('renders children when nothing fails', () => {
    const h = createHarness();
    render(
      <ErrorBoundary storage={h.services.storage} reload={() => undefined}>
        <p>fine</p>
      </ErrorBoundary>,
    );
    expect(screen.getByText('fine')).toBeInTheDocument();
    expect(screen.queryByTestId('error-fallback')).toBeNull();
  });

  it('shows a plain message with no error details, and logs only to the console', async () => {
    const h = createHarness();
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { container } = render(
      <ErrorBoundary storage={h.services.storage} reload={() => undefined}>
        <Boom />
      </ErrorBoundary>,
    );
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Something went wrong' }),
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/secret|file\.ts|Boom|stack/i);
    expect(log).toHaveBeenCalled();
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it('Reload reloads without touching saved data', () => {
    const h = createHarness();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    h.backend.data.set('chronograph.settings', '{"version":1}');
    const reload = vi.fn();
    render(
      <ErrorBoundary storage={h.services.storage} reload={reload}>
        <Boom />
      </ErrorBoundary>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect(reload).toHaveBeenCalledTimes(1);
    expect(h.backend.data.has('chronograph.settings')).toBe(true);
  });

  it('Reset saved data removes the seven chronograph keys (even newer-version data), keeps others, then reloads', () => {
    const h = createHarness();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    h.backend.data.set(settingsKey.key, '{"version":99,"theme":"dark"}');
    h.backend.data.set(displayKey.key, '{"version":99}');
    h.backend.data.set(recentsKey.key, '{"version":99,"items":[]}');
    h.backend.data.set(pinsKey.key, '{"version":99,"items":[]}');
    h.backend.data.set(presetsKey.key, '{"version":99,"items":[]}');
    h.backend.data.set(timersKey.key, '{"version":2,"items":[]}');
    h.backend.data.set(activeKey.key, '{"version":99}');
    h.backend.data.set('other.app', 'keep');
    const reload = vi.fn();
    render(
      <ErrorBoundary storage={h.services.storage} reload={reload}>
        <Boom />
      </ErrorBoundary>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Reset saved data' }));
    expect([...h.backend.data.keys()]).toEqual(['other.app']);
    expect(displayKey.key).toBe('chronograph.display');
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
