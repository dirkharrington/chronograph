import { render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { useEffect } from 'react';
import { describe, expect, it } from 'vitest';
import { createHarness } from '../test/fakes/services';
import { useServices } from './services';

function Announcer() {
  const { announce } = useServices();
  useEffect(() => {
    announce('tea, 4 min, started');
  }, [announce]);
  return null;
}

describe('AppServicesProvider accessibility (axe)', () => {
  it('has no axe violations with the live region and an announced message', async () => {
    const h = createHarness();
    const { container } = render(
      <h.Wrapper>
        <main>
          <h1>Timer</h1>
          <Announcer />
        </main>
      </h.Wrapper>,
    );
    expect(await screen.findByText('tea, 4 min, started')).toBeInTheDocument();
    const results = await axe.run(container, {
      // A fragment under test has no page landmarks; the 'region' rule judges whole pages (e2e covers that).
      rules: { region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});
