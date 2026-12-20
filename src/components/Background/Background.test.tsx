/// <reference types="node" />
import { act, fireEvent, render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Profiler, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AppServicesProvider } from '../../app/services';
import type { AssetManifest } from '../../assets/assets';
import { msUntilNextRotation } from '../../settings/backgroundRotation';
import { createSettingsStore, type BackgroundRotation } from '../../settings/settingsStore';
import { CountdownBlock } from '../CountdownBlock/CountdownBlock';
import { createHarness } from '../../test/fakes/services';
import { Background } from './Background';

const fixture: AssetManifest = {
  defaults: { soundId: 'chime', backgroundId: 'plain' },
  sounds: [],
  backgrounds: [
    {
      id: 'moss',
      title: 'Moss',
      url: '/assets/moss.webp',
      thumbUrl: '/t/moss.webp',
      tone: 'dark',
      objectPosition: 'center',
    },
    {
      id: 'dunes',
      title: 'Dunes',
      url: '/assets/dunes.webp',
      thumbUrl: '/t/dunes.webp',
      tone: 'light',
      objectPosition: '30% 70%',
    },
    {
      id: 'lake',
      title: 'Lake',
      url: '/assets/lake.webp',
      thumbUrl: '/t/lake.webp',
      tone: 'dark',
      objectPosition: 'center',
    },
  ],
  credits: [],
};

function setup(backgroundId: string) {
  const h = createHarness();
  const settings = createSettingsStore({ storage: h.services.storage, manifest: fixture });
  settings.update({ backgroundId });
  const services = { ...h.services, manifest: fixture, settings };
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <AppServicesProvider services={services}>{children}</AppServicesProvider>
  );
  return { h, settings, Wrapper };
}

describe('Background', () => {
  it('renders only the plain layer for "plain"', () => {
    const { Wrapper } = setup('plain');
    render(<Background />, { wrapper: Wrapper });
    const root = screen.getByTestId('background');
    expect(root).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByTestId('background-photo')).toBeNull();
    expect(screen.queryByTestId('background-scrim')).toBeNull();
  });

  it('sets the photo through custom properties and uses the dark-photo scrim', () => {
    const { Wrapper } = setup('moss');
    render(<Background />, { wrapper: Wrapper });
    const photo = screen.getByTestId('background-photo');
    expect(photo.style.getPropertyValue('--bg-image')).toBe('url("/assets/moss.webp")');
    expect(photo.style.getPropertyValue('--bg-position')).toBe('center');
    expect(photo.getAttribute('style')).not.toMatch(/background/);
    expect(screen.getByTestId('background-scrim').className).toMatch(/dark/);
  });

  it('uses the light-photo scrim and the entry objectPosition', () => {
    const { Wrapper } = setup('dunes');
    render(<Background />, { wrapper: Wrapper });
    expect(screen.getByTestId('background-photo').style.getPropertyValue('--bg-position')).toBe(
      '30% 70%',
    );
    expect(screen.getByTestId('background-scrim').className).toMatch(/light/);
  });

  it('switches between plain and photos when the setting changes', () => {
    const { Wrapper, settings } = setup('moss');
    render(<Background />, { wrapper: Wrapper });
    act(() => settings.update({ backgroundId: 'dunes' }));
    expect(screen.getByTestId('background-photo').style.getPropertyValue('--bg-image')).toBe(
      'url("/assets/dunes.webp")',
    );
    act(() => settings.update({ backgroundId: 'plain' }));
    expect(screen.queryByTestId('background-photo')).toBeNull();
  });

  it('has no axe violations', async () => {
    const { Wrapper } = setup('moss');
    const { container } = render(
      <Wrapper>
        <main>
          <h1>Timer</h1>
          <Background />
        </main>
      </Wrapper>,
    );
    const results = await axe.run(container, {
      // A fragment under test has no page landmarks; the 'region' rule judges whole pages (e2e covers that).
      rules: { region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});

const MIN = 60_000;
const photoEl = () => screen.getByTestId('background-photo');
const layers = () => screen.getByTestId('background').children;

function rotating(startId = 'moss', intervalMinutes: 5 | 15 | 60 = 5) {
  const ctx = setup('plain');
  const rotation: BackgroundRotation = {
    intervalMinutes,
    anchorAtMs: ctx.h.clock.now(),
    startBackgroundId: startId,
  };
  act(() => ctx.settings.update({ rotation }));
  return { ...ctx, rotation };
}

describe('Background rotation (B18)', () => {
  it('arms nothing without a rotation; with one it arms one timeout and one wake listener', () => {
    const { h, Wrapper, settings } = setup('moss');
    const baseTimers = h.scheduler.pendingCount;
    const wake = h.visibility.listenerCount;
    render(<Background />, { wrapper: Wrapper });
    expect(h.scheduler.pendingCount).toBe(baseTimers);
    expect(h.visibility.listenerCount).toBe(wake);
    const at = h.clock.now();
    const rotation: BackgroundRotation = {
      intervalMinutes: 15,
      anchorAtMs: at - 1000,
      startBackgroundId: 'moss',
    };
    act(() => settings.update({ rotation }));
    expect(h.scheduler.pendingCount).toBe(baseTimers + 1);
    expect(h.visibility.listenerCount).toBe(wake + 1);
    h.scheduler.advance(msUntilNextRotation(rotation, at) - 1);
    expect(photoEl()).toHaveAttribute('data-background-id', 'moss');
    act(() => h.scheduler.advance(1));
    expect(photoEl()).toHaveAttribute('data-background-id', 'dunes');
  });

  it('steps through the manifest order, wraps, and tracks each photo tone and url', () => {
    const { h, Wrapper } = rotating();
    render(<Background />, { wrapper: Wrapper });
    const expected = [
      ['moss', 'dark', '/assets/moss.webp'],
      ['dunes', 'light', '/assets/dunes.webp'],
      ['lake', 'dark', '/assets/lake.webp'],
      ['moss', 'dark', '/assets/moss.webp'],
    ] as const;
    for (const [i, [id, tone, url]] of expected.entries()) {
      if (i > 0) act(() => h.scheduler.advance(5 * MIN));
      expect(photoEl()).toHaveAttribute('data-background-id', id);
      expect(photoEl().style.getPropertyValue('--bg-image')).toBe(`url(${JSON.stringify(url)})`);
      expect(screen.getByTestId('background-scrim').className).toContain(tone);
    }
  });

  it('does nothing while hidden, and a wake jumps straight to the right photo as one change', () => {
    const { h, Wrapper } = rotating();
    render(<Background />, { wrapper: Wrapper });
    h.visibility.setVisible(false);
    act(() => h.scheduler.advance(5 * MIN));
    expect(photoEl()).toHaveAttribute('data-background-id', 'moss');
    expect(h.scheduler.pendingCount).toBe(0);
    h.clock.set(h.clock.now() + 7 * MIN);
    act(() => h.visibility.wake());
    expect(photoEl()).toHaveAttribute('data-background-id', 'lake');
    expect(layers()).toHaveLength(2);
    expect(h.scheduler.pendingCount).toBe(1);
    // a wake with a timeout pending replaces it instead of adding another
    act(() => h.visibility.wake());
    expect(h.scheduler.pendingCount).toBe(1);
  });

  it('positive control: the same fire while visible does change the photo', () => {
    const { h, Wrapper } = rotating();
    render(<Background />, { wrapper: Wrapper });
    act(() => h.scheduler.advance(5 * MIN));
    expect(photoEl()).toHaveAttribute('data-background-id', 'dunes');
  });

  it('crossfades with two wrappers that each hold their own photo and scrim', () => {
    const { h, Wrapper } = rotating();
    render(<Background />, { wrapper: Wrapper });
    expect(layers()).toHaveLength(1);
    act(() => h.scheduler.advance(5 * MIN));
    expect(layers()).toHaveLength(2);
    const [outgoing, incoming] = [...layers()] as HTMLElement[];
    expect(outgoing?.className).toContain('outgoing');
    expect(incoming?.className).not.toContain('outgoing');
    expect(outgoing?.children).toHaveLength(2);
    expect(outgoing?.children[0]).toHaveAttribute('data-background-id', 'moss');
    expect(outgoing?.children[1]?.className).toContain('scrim');
    expect(incoming?.children[0]).toBe(photoEl());
    expect(incoming?.children[1]).toBe(screen.getByTestId('background-scrim'));
    expect(screen.getAllByTestId('background-photo')).toHaveLength(1);
    fireEvent.animationEnd(outgoing as HTMLElement);
    expect(layers()).toHaveLength(2);
    fireEvent.animationEnd(incoming as HTMLElement);
    expect(layers()).toHaveLength(1);
    expect(photoEl()).toHaveAttribute('data-background-id', 'dunes');
    fireEvent.animationEnd(layers()[0] as HTMLElement); // already settled: nothing to remove
    expect(layers()).toHaveLength(1);
  });

  it('keeps at most two wrappers across several changes with no animationend', () => {
    const { h, Wrapper } = rotating();
    render(<Background />, { wrapper: Wrapper });
    for (let i = 0; i < 3; i++) act(() => h.scheduler.advance(5 * MIN));
    expect(layers()).toHaveLength(2);
  });

  it('drops the outgoing photo when going to Plain and fades in from Plain', () => {
    const { settings, Wrapper } = setup('moss');
    render(<Background />, { wrapper: Wrapper });
    act(() => settings.update({ backgroundId: 'dunes' }));
    expect(layers()).toHaveLength(2);
    act(() => settings.update({ backgroundId: 'plain' }));
    expect(layers()).toHaveLength(0);
    act(() => settings.update({ backgroundId: 'lake' }));
    expect(layers()).toHaveLength(1);
  });

  it('starting rotation from Plain shows the first photo without a stale one', () => {
    const { h, settings, Wrapper } = setup('dunes');
    render(<Background />, { wrapper: Wrapper });
    act(() => settings.update({ backgroundId: 'plain' }));
    act(() =>
      settings.update({
        rotation: { intervalMinutes: 15, anchorAtMs: h.clock.now(), startBackgroundId: 'moss' },
      }),
    );
    expect(layers()).toHaveLength(1);
    expect(photoEl()).toHaveAttribute('data-background-id', 'moss');
  });

  it('leaves the countdown alone: a step commits nothing for CountdownBlock', () => {
    const { h, Wrapper } = rotating();
    const onRender = vi.fn();
    render(
      <Wrapper>
        <Background />
        <Profiler id="countdown" onRender={onRender}>
          <CountdownBlock />
        </Profiler>
      </Wrapper>,
    );
    const before = onRender.mock.calls.length;
    act(() => h.scheduler.advance(5 * MIN));
    expect(photoEl()).toHaveAttribute('data-background-id', 'dunes');
    expect(onRender.mock.calls.length).toBe(before);
    // positive control: a timer tick in the same harness commits it
    act(() => {
      h.services.timer.start({ label: 'x', durationSeconds: 60 });
    });
    expect(onRender.mock.calls.length).toBeGreaterThan(before);
  });

  it('clears the timeout and wake listener on unmount and when rotation stops', () => {
    const { h, Wrapper, settings } = rotating();
    const base = h.scheduler.pendingCount;
    const wake = h.visibility.listenerCount; // the timer controller listens too
    const view = render(<Background />, { wrapper: Wrapper });
    expect(h.scheduler.pendingCount).toBe(base + 1);
    act(() => settings.update({ rotation: null }));
    expect(h.scheduler.pendingCount).toBe(base);
    expect(h.visibility.listenerCount).toBe(wake);
    act(() =>
      settings.update({
        rotation: { intervalMinutes: 5, anchorAtMs: h.clock.now(), startBackgroundId: 'moss' },
      }),
    );
    expect(h.visibility.listenerCount).toBe(wake + 1);
    view.unmount();
    expect(h.scheduler.pendingCount).toBe(base);
    expect(h.visibility.listenerCount).toBe(wake);
  });

  it('cleans up even when unmounted while hidden with no timeout pending', () => {
    const { h, Wrapper } = rotating();
    const wake = h.visibility.listenerCount;
    const view = render(<Background />, { wrapper: Wrapper });
    expect(h.visibility.listenerCount).toBe(wake + 1);
    h.visibility.setVisible(false);
    act(() => h.scheduler.advance(5 * MIN));
    view.unmount();
    expect(h.visibility.listenerCount).toBe(wake);
  });
});

describe('Background crossfade CSS and tokens', () => {
  // Read as text: jsdom runs no CSS animations, so the fade can only be checked in the stylesheet.
  const css = readFileSync(resolve(import.meta.dirname, 'Background.module.css'), 'utf8');
  const tokens = readFileSync(resolve(import.meta.dirname, '../../theme/tokens.css'), 'utf8');

  it('animates the layer opacity over --duration-crossfade', () => {
    expect(css).toMatch(/\.layer\s*\{[^}]*animation:\s*fade-in var\(--duration-crossfade\)/);
    expect(css).toMatch(/@keyframes fade-in[^]*opacity/);
  });

  it('removes the animation and hides the outgoing layer under reduced motion', () => {
    const reduced = css.slice(css.indexOf('prefers-reduced-motion: reduce'));
    expect(reduced).toMatch(/\.layer\s*\{\s*animation:\s*none/);
    expect(reduced).toMatch(/\.outgoing\s*\{\s*display:\s*none/);
  });

  it('defines the token as 600ms and zeroes it under reduced motion', () => {
    expect(tokens).toMatch(/--duration-crossfade:\s*600ms/);
    const reduced = tokens.slice(tokens.indexOf('prefers-reduced-motion: reduce'));
    expect(reduced).toMatch(/--duration-crossfade:\s*0ms/);
  });
});
