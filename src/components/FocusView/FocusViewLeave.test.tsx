import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import { createHarness } from '../../test/fakes/services';
import { FocusViewLeave } from './FocusViewLeave';

describe('FocusViewLeave', () => {
  it('is a named button with its shortcuts, and leaves focus view on click', async () => {
    const h = createHarness();
    h.services.focusView.enter();
    const { container } = render(<FocusViewLeave />, { wrapper: h.Wrapper });
    const button = screen.getByRole('button', { name: 'Leave focus view' });
    expect(button).toHaveAttribute('data-testid', 'focus-view-leave');
    expect(button).toHaveAttribute('title', 'Leave focus view (Esc)');
    expect(button).toHaveAttribute('aria-keyshortcuts', 'Escape Alt+Shift+F');
    const icon = button.querySelector('svg');
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(icon).toHaveAttribute('focusable', 'false');
    expect(icon?.querySelector('title')).toBeNull();
    const results = await axe.run(container, { rules: { region: { enabled: false } } });
    expect(results.violations).toEqual([]);
    await userEvent.click(button);
    expect(h.services.focusView.getSnapshot().on).toBe(false);
  });
});
