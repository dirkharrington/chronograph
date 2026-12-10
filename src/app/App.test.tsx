import { render, screen } from '@testing-library/react';
import { App } from './App';

describe('App shell', () => {
  it('renders the banner with the app name', () => {
    render(<App />);
    expect(screen.getByRole('banner')).toHaveTextContent('Chronograph');
  });

  it('renders main with an h1 "Ready"', () => {
    render(<App />);
    expect(screen.getByRole('main')).toContainElement(
      screen.getByRole('heading', { level: 1, name: 'Ready' }),
    );
  });
});
