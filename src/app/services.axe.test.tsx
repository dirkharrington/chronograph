import { act, render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { useEffect } from 'react';
import { describe, expect, it } from 'vitest';
import { CountdownBlock } from '../components/CountdownBlock/CountdownBlock';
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

describe('several timers accessibility (axe)', () => {
  const run = async (specs: readonly { label: string; durationSeconds: number }[]) => {
    const h = createHarness(undefined, { capacity: 4 });
    const { container } = render(
      <h.Wrapper>
        <main>
          <CountdownBlock />
        </main>
      </h.Wrapper>,
    );
    act(() => {
      for (const spec of specs) h.services.timer.start(spec);
    });
    return axe.run(container, { rules: { region: { enabled: false } } });
  };

  it('has no violations with three tiles, repeated names kept apart by the suffix', async () => {
    const results = await run([
      { label: 'tea', durationSeconds: 240 },
      { label: 'tea', durationSeconds: 300 },
      { label: 'rice', durationSeconds: 600 },
    ]);
    expect(results.violations).toEqual([]);
  });

  it('positive control: axe flags two tiles both named "tea" without the suffix', async () => {
    const { container } = render(
      <main>
        <section aria-labelledby="a" tabIndex={-1}>
          <h2 id="a">tea</h2>
        </section>
        <section aria-labelledby="b" tabIndex={-1}>
          <h2 id="b">tea</h2>
        </section>
      </main>,
    );
    const results = await axe.run(container, { rules: { region: { enabled: false } } });
    expect(results.violations.map((v) => v.id)).toContain('landmark-unique');
  });
});
