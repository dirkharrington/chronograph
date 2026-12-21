import { afterEach, describe, expect, it } from 'vitest';
import { focusTimer } from './focusTimer';

function section(id: string | null, extra = ''): HTMLElement {
  const el = document.createElement('section');
  el.tabIndex = -1;
  if (id !== null) el.dataset['timerId'] = id;
  else el.setAttribute('aria-labelledby', 'timer-label');
  el.id = extra;
  document.body.append(el);
  return el;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('focusTimer', () => {
  it('focuses the section with that id, comparing dataset.timerId', () => {
    section('a');
    const b = section('b');
    focusTimer('b');
    expect(document.activeElement).toBe(b);
  });

  it('without an id: the idle section with no timers, the one section with one', () => {
    const idle = section(null);
    focusTimer();
    expect(document.activeElement).toBe(idle);
    idle.remove();
    const one = section('a');
    focusTimer();
    expect(document.activeElement).toBe(one);
    focusTimer('gone'); // not on the page: the same fallback
    expect(document.activeElement).toBe(one);
  });

  it('with several: #timers-heading, or the first section until the heading exists', () => {
    const a = section('a');
    section('b');
    focusTimer();
    expect(document.activeElement).toBe(a);
    const heading = document.createElement('h1');
    heading.id = 'timers-heading';
    heading.tabIndex = -1;
    document.body.append(heading);
    focusTimer();
    expect(document.activeElement).toBe(heading);
  });

  it('never builds a selector from an id: quotes and brackets throw nothing and focus the fallback', () => {
    const a = section('a');
    const hostile = section('x"] , [data-timer-id="a');
    expect(() => {
      focusTimer('nope"]');
    }).not.toThrow();
    expect(document.activeElement).toBe(a);
    focusTimer('x"] , [data-timer-id="a');
    expect(document.activeElement).toBe(hostile);
  });

  it('does nothing when the page has no section at all', () => {
    expect(() => {
      focusTimer('a');
    }).not.toThrow();
  });
});
