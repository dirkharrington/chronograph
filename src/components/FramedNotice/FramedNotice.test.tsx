import { render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import { FramedNotice } from './FramedNotice';

describe('FramedNotice', () => {
  it('renders the notice, one h1 and a new-tab link to the given href', () => {
    render(<FramedNotice href="https://example.test/chronograph/" />);
    const main = screen.getByTestId('framed-notice');
    expect(main.tagName).toBe('MAIN');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Chronograph');
    expect(screen.getByText("Chronograph can't run inside another page.")).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Open Chronograph' });
    expect(link).toHaveAttribute('href', 'https://example.test/chronograph/');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('has no axe violations', async () => {
    const { container } = render(<FramedNotice href="https://example.test/chronograph/" />);
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });
});
