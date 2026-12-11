import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import { createHarness } from '../../test/fakes/services';
import { CommandBar } from './CommandBar';

describe('CommandBar accessibility (axe)', () => {
  it.each([['valid', 'tea 4m'], ['invalid after Enter', 'tea{Enter}']])(
    'has no violations (%s)',
    async (_name, typed) => {
      const h = createHarness();
      const { container } = render(
        <h.Wrapper>
          <main>
            <CommandBar />
          </main>
        </h.Wrapper>,
      );
      await userEvent.type(screen.getByRole('textbox'), typed);
      const results = await axe.run(container, {
        // A fragment under test has no page landmarks; the 'region' rule judges whole pages (e2e covers that).
        rules: { region: { enabled: false } },
      });
      expect(results.violations).toEqual([]);
    },
  );
});
