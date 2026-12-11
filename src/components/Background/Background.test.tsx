import { act, render, screen } from '@testing-library/react';
import axe from 'axe-core';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { AppServicesProvider } from '../../app/services';
import type { AssetManifest } from '../../assets/assets';
import { createSettingsStore } from '../../settings/settingsStore';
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
  return { settings, Wrapper };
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
