import { act, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useMinuteLeftAnnouncement } from '../components/LiveAnnouncer/announcer';
import { useRecents } from '../recents/useRecents';
import { useSettings } from '../settings/useSettings';
import { createHarness } from '../test/fakes/services';
import { useTimerActions, useTimers } from '../timer/useTimer';
import { AppServicesProvider, useServices } from './services';

describe('useServices', () => {
  it('throws outside the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(() => useServices())).toThrow('inside AppServicesProvider');
  });

  it('returns the services inside the provider', () => {
    const h = createHarness();
    const { result } = renderHook(() => useServices(), { wrapper: h.Wrapper });
    expect(result.current.timer).toBe(h.services.timer);
  });
});

describe('live region', () => {
  it('is a polite, atomic region that starts empty', () => {
    const h = createHarness();
    render(<h.Wrapper>content</h.Wrapper>);
    const region = screen.getByTestId('live-announcer');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(region).toBeEmptyDOMElement();
  });

  it('announces through useServices().announce, and again for the same text', () => {
    const h = createHarness();
    const { result } = renderHook(() => useServices(), { wrapper: h.Wrapper });
    act(() => result.current.announce('Paused'));
    const region = screen.getByTestId('live-announcer');
    const first = region.firstElementChild;
    expect(region).toHaveTextContent('Paused');
    act(() => result.current.announce('Paused'));
    expect(region.firstElementChild).not.toBe(first);
  });

  it('renders announcements as text, never markup', () => {
    const h = createHarness();
    const { result } = renderHook(() => useServices(), { wrapper: h.Wrapper });
    act(() => result.current.announce('<img src=x onerror=alert(1)>'));
    expect(screen.getByTestId('live-announcer').querySelector('img')).toBeNull();
  });
});

describe('timer hooks', () => {
  it('useTimers follows the controller', () => {
    const h = createHarness();
    const { result } = renderHook(() => useTimers(), { wrapper: h.Wrapper });
    expect(result.current.timers).toEqual([]);
    act(() => {
      h.services.timer.start({ label: null, durationSeconds: 60 });
    });
    expect(result.current.timers[0]?.state.status).toBe('running');
  });

  it('actions drive the timer, record recents on start, and announce', () => {
    const h = createHarness();
    const { result } = renderHook(
      () => ({ actions: useTimerActions(), timer: useTimers(), region: undefined }),
      { wrapper: h.Wrapper },
    );
    const text = () => screen.getByTestId('live-announcer').textContent;

    act(() => {
      result.current.actions.start({ label: 'tea', durationSeconds: 240 });
    });
    expect(text()).toBe('tea, 4 min, started');
    expect(h.services.recents.getSnapshot()).toHaveLength(1);

    act(() => result.current.actions.pause(h.first().id));
    expect(text()).toBe('Paused');
    expect(result.current.timer.timers[0]?.state.status).toBe('paused');
    act(() => result.current.actions.resume(h.first().id));
    expect(text()).toBe('Resumed');
    act(() => result.current.actions.togglePause(h.first().id));
    expect(text()).toBe('Paused');
    act(() => result.current.actions.togglePause(h.first().id));
    expect(text()).toBe('Resumed');
    act(() => result.current.actions.reset(h.first().id));
    expect(text()).toBe('Reset');
    act(() => result.current.actions.stop(h.first().id));
    expect(text()).toBe('Stopped');
    expect(result.current.timer.timers).toEqual([]);

    act(() => {
      result.current.actions.start({ label: null, durationSeconds: 90 });
    });
    expect(text()).toBe('1 min 30 s, started');
  });

  it('addMinute and dismissMissed pass through without announcing', () => {
    const h = createHarness();
    const { result } = renderHook(() => useTimerActions(), { wrapper: h.Wrapper });
    const stopRinging = vi.spyOn(h.services.timer, 'stopRinging');
    const addMinute = vi.spyOn(h.services.timer, 'addMinute');
    const dismissMissed = vi.spyOn(h.services.timer, 'dismissMissed');
    act(() => {
      result.current.stopRinging(['x']);
      result.current.addMinute('x');
      result.current.dismissMissed('x');
    });
    expect(stopRinging).toHaveBeenCalledWith(['x']);
    expect(addMinute).toHaveBeenCalled();
    expect(dismissMissed).toHaveBeenCalled();
  });
});

describe('adjust announcements (B1)', () => {
  const text = () => screen.getByTestId('live-announcer').textContent;
  function started() {
    const h = createHarness();
    const hook = renderHook(() => useTimerActions(), { wrapper: h.Wrapper });
    act(() => {
      hook.result.current.start({ label: null, durationSeconds: 600 });
    });
    return { h, actions: hook.result };
  }

  it.each([
    [60_000, 'Added 1 minute'],
    [-60_000, 'Removed 1 minute'],
    [120_000, 'Added 2 minutes'],
    [90_000, 'Added 1 min 30 s'],
    [-90_000, 'Removed 1 min 30 s'],
  ])('adjust(%i) announces %s', (delta, expected) => {
    const { h, actions } = started();
    act(() => {
      expect(actions.current.adjust(h.first().id, delta)).toBe(true);
    });
    expect(text()).toBe(expected);
  });

  it('announces nothing when the controller returns false, and never records recents', () => {
    const { h, actions } = started();
    const add = vi.spyOn(h.services.recents, 'add');
    const before = text();
    act(() => {
      expect(actions.current.adjust(h.first().id, 0)).toBe(false);
    });
    expect(text()).toBe(before);
    act(() => {
      actions.current.adjust(h.first().id, 60_000);
    });
    expect(text()).toBe('Added 1 minute');
    expect(add).not.toHaveBeenCalled();
    act(() => {
      actions.current.start({ label: null, durationSeconds: 60 });
    });
    expect(add).toHaveBeenCalledTimes(1);
  });

  it('announces "1 minute left" after +1 min on a 90 s timer at 50 s left', () => {
    const h = createHarness();
    const { result } = renderHook(() => useTimerActions(), { wrapper: h.Wrapper });
    act(() => {
      result.current.start({ label: null, durationSeconds: 90 });
    });
    act(() => h.scheduler.advance(40_000)); // 50 s left
    act(() => {
      result.current.adjust(h.first().id, 60_000);
    }); // 110 s left
    act(() => h.scheduler.advance(50_000)); // 60 s left
    expect(text()).toBe('1 minute left');
  });
});

describe('clearLabel announcements (B22)', () => {
  const text = () => screen.getByTestId('live-announcer').textContent;

  it('announces "Label cleared" only when it returns true, and leaves recents alone', () => {
    const h = createHarness();
    const { result } = renderHook(() => useTimerActions(), { wrapper: h.Wrapper });
    const add = vi.spyOn(h.services.recents, 'add');
    act(() => {
      result.current.start({ label: 'tea', durationSeconds: 240 });
    });
    expect(add).toHaveBeenCalledTimes(1);
    act(() => {
      expect(result.current.clearLabel(h.first().id)).toBe(true);
    });
    expect(text()).toBe('Label cleared');
    act(() => result.current.pause(h.first().id));
    expect(text()).toBe('Paused');
    act(() => {
      expect(result.current.clearLabel(h.first().id)).toBe(false);
    });
    expect(text()).toBe('Paused');
    expect(add).toHaveBeenCalledTimes(1);
  });
});

describe('minute-left announcement', () => {
  it('announces once for a timer longer than 2 minutes and again after a reset', () => {
    const h = createHarness();
    const { result } = renderHook(() => useTimerActions(), { wrapper: h.Wrapper });
    const text = () => screen.getByTestId('live-announcer').textContent;
    act(() => {
      result.current.start({ label: null, durationSeconds: 180 });
    });
    act(() => h.scheduler.advance(110_000)); // 70 s left
    expect(text()).toBe('3 min, started');
    act(() => h.scheduler.advance(10_000)); // 60 s left
    expect(text()).toBe('1 minute left');
    act(() => result.current.pause(h.first().id));
    act(() => result.current.reset(h.first().id)); // full length again
    act(() => result.current.resume(h.first().id));
    act(() => h.scheduler.advance(125_000));
    expect(text()).toBe('1 minute left');
  });

  it('stays quiet for a 2 minute timer, while paused, and after the alarm', () => {
    const h = createHarness();
    const { result } = renderHook(() => useTimerActions(), { wrapper: h.Wrapper });
    const text = () => screen.getByTestId('live-announcer').textContent;
    act(() => {
      result.current.start({ label: null, durationSeconds: 120 });
    });
    act(() => h.scheduler.advance(70_000));
    expect(text()).toBe('2 min, started');
    act(() => result.current.stop(h.first().id));

    act(() => {
      result.current.start({ label: null, durationSeconds: 180 });
    });
    act(() => h.scheduler.advance(125_000));
    act(() => result.current.pause(h.first().id));
    expect(text()).toBe('Paused'); // the minute-left message was replaced by Paused
    act(() => h.scheduler.advance(180_000));
    act(() => result.current.resume(h.first().id));
    act(() => h.scheduler.advance(60_000)); // ringing
    expect(h.first().state.status).toBe('ringing');
    act(() => result.current.addMinute(h.first().id));
    act(() => h.scheduler.advance(10_000));
    expect(text()).toBe('Resumed'); // no minute-left message after resume or +1 min
  });
});

describe('useRecents', () => {
  it('lists, restarts by index (no-op out of range) and removes', () => {
    const h = createHarness();
    h.services.recents.add({ label: 'tea', durationSeconds: 240 });
    const { result } = renderHook(() => ({ recents: useRecents(), timer: useTimers() }), {
      wrapper: h.Wrapper,
    });
    expect(result.current.recents.items).toHaveLength(1);
    act(() => result.current.recents.restart(3));
    expect(result.current.timer.timers).toEqual([]);
    act(() => result.current.recents.restart(0));
    expect(result.current.timer.timers[0]?.state).toMatchObject({
      status: 'running',
      timer: { label: 'tea', durationSeconds: 240 },
    });
    const id = result.current.recents.items[0]?.id ?? '';
    act(() => result.current.recents.remove(id));
    expect(result.current.recents.items).toHaveLength(0);
  });
});

describe('useRecents togglePin (B4)', () => {
  it('announces Pinned and Unpinned once each, and nothing for an unknown id', () => {
    const h = createHarness();
    h.services.recents.add({ label: 'tea', durationSeconds: 240 });
    h.services.recents.add({ label: null, durationSeconds: 90 });
    const { result } = renderHook(() => useRecents(), { wrapper: h.Wrapper });
    const text = () => screen.getByTestId('live-announcer').textContent;
    const [first] = result.current.items;
    const tea = result.current.items.find((i) => i.label === 'tea')?.id ?? '';
    expect(first?.label).toBeNull();
    act(() => result.current.togglePin('nope'));
    expect(text()).toBe('');
    act(() => result.current.togglePin(tea));
    expect(text()).toBe('Pinned tea, 4 min');
    expect(result.current.items[0]).toMatchObject({ id: tea, pinned: true });
    act(() => result.current.togglePin(tea));
    expect(text()).toBe('Unpinned tea, 4 min');
    const bare = result.current.items.find((i) => i.label === null)?.id ?? '';
    act(() => result.current.togglePin(bare));
    expect(text()).toBe('Pinned 1 min 30 s');
    vi.spyOn(h.services.recents, 'unpin').mockReturnValue(false);
    act(() => result.current.togglePin(bare));
    expect(text()).toBe('Pinned 1 min 30 s'); // the store changed nothing, so nothing new was announced
  });
});

describe('useRecents rename (B10)', () => {
  it('returns and announces renamed, merged and unchanged; the running timer keeps its name', () => {
    const h = createHarness();
    h.services.recents.add({ label: 'coffee', durationSeconds: 240 });
    h.services.recents.add({ label: 'tae', durationSeconds: 240 });
    const { result } = renderHook(() => ({ recents: useRecents(), timer: useTimers() }), {
      wrapper: h.Wrapper,
    });
    const text = () => screen.getByTestId('live-announcer').textContent;
    const id = (label: string) =>
      result.current.recents.items.find((i) => i.label === label)?.id ?? '';
    act(() => result.current.recents.restart(0)); // tae 4m, running
    const active = h.backend.data.get('chronograph.timers');
    const spy = vi.spyOn(h.services.recents, 'rename');
    let outcome = '';
    act(() => {
      outcome = result.current.recents.rename(id('tae'), 'tea');
    });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(outcome).toBe('renamed');
    expect(text()).toBe('Renamed to tea, 4 min');
    expect(result.current.recents.items.map((i) => i.label)).toContain('tea');
    expect(h.backend.data.get('chronograph.timers')).toBe(active);
    expect(result.current.timer.timers[0]?.state).toMatchObject({ timer: { label: 'tae' } });

    act(() => {
      outcome = result.current.recents.rename(id('tea'), null);
    });
    expect(outcome).toBe('renamed');
    expect(text()).toBe('Renamed to 4 min');

    act(() => {
      outcome = result.current.recents.rename(id('coffee'), null);
    });
    expect(outcome).toBe('merged');
    expect(text()).toBe('Merged with 4 min');

    const before = text();
    act(() => {
      outcome = result.current.recents.rename('nope', 'x');
    });
    expect(outcome).toBe('unchanged');
    act(() => {
      outcome = result.current.recents.rename(result.current.recents.items[0]?.id ?? '', null);
    });
    expect(outcome).toBe('unchanged');
    expect(text()).toBe(before);
  });

  it("announces merging with a named card by that card's name", () => {
    const h = createHarness();
    h.services.recents.add({ label: 'coffee', durationSeconds: 180 });
    h.services.recents.add({ label: 'cofee', durationSeconds: 180 });
    const { result } = renderHook(() => useRecents(), { wrapper: h.Wrapper });
    const typo = result.current.items.find((i) => i.label === 'cofee')?.id ?? '';
    let outcome = '';
    act(() => {
      outcome = result.current.rename(typo, 'Coffee');
    });
    expect(outcome).toBe('merged');
    expect(screen.getByTestId('live-announcer').textContent).toBe('Merged with coffee, 3 min');
  });
});

describe('useSettings', () => {
  it('returns and updates settings', () => {
    const h = createHarness();
    const { result } = renderHook(() => useSettings(), { wrapper: h.Wrapper });
    expect(result.current.settings.volume).toBe(70);
    act(() => result.current.update({ volume: 20 }));
    expect(result.current.settings.volume).toBe(20);
  });
});

describe('AppServicesProvider', () => {
  it('keeps one value while services stay the same', () => {
    const h = createHarness();
    const seen: unknown[] = [];
    function Probe() {
      seen.push(useServices());
      return null;
    }
    const { rerender } = render(
      <AppServicesProvider services={h.services}>
        <Probe />
      </AppServicesProvider>,
    );
    rerender(
      <AppServicesProvider services={h.services}>
        <Probe />
      </AppServicesProvider>,
    );
    expect(new Set(seen).size).toBe(1);
  });

  it('clear announces once, returns false with nothing to clear, and canClear follows other stores', () => {
    const h = createHarness();
    h.services.recents.add({ label: 'tea', durationSeconds: 240 });
    const { result } = renderHook(() => ({ recents: useRecents(), services: useServices() }), {
      wrapper: h.Wrapper,
    });
    const text = () => screen.getByTestId('live-announcer').textContent;
    expect(result.current.recents.canClear).toBe(true);
    expect(text()).toBe('');
    let cleared = false;
    act(() => {
      cleared = result.current.recents.clear();
    });
    expect(cleared).toBe(true);
    expect(result.current.recents.canClear).toBe(false);
    expect(text()).toBe('Recent timers cleared');
    act(() => result.current.services.announce('other'));
    act(() => {
      cleared = result.current.recents.clear();
    });
    expect(cleared).toBe(false);
    expect(text()).toBe('other');
  });

  it('canClear re-renders after another store on the same backend clears', () => {
    const h = createHarness();
    h.services.recents.add({ label: 'tea', durationSeconds: 240 });
    const { result } = renderHook(() => useRecents(), { wrapper: h.Wrapper });
    expect(result.current.canClear).toBe(true);
    act(() => {
      h.backend.removeItem('chronograph.recents');
      h.events.emit('chronograph.recents', null);
    });
    expect(result.current.canClear).toBe(false);
  });
});

describe('announcements with several timers (B16g)', () => {
  function setupTwo() {
    const h = createHarness(undefined, { capacity: 4 });
    const { result } = renderHook(() => useTimerActions(), { wrapper: h.Wrapper });
    const text = () => screen.getByTestId('live-announcer').textContent;
    const idOf = (name: string) =>
      h.services.timer.getSnapshot().timers.find((v) => v.state.timer.label === name)!.id;
    act(() => {
      result.current.start({ label: 'tea', durationSeconds: 300 });
    });
    return { h, result, text, idOf };
  }

  it('(1) with one timer set the texts are the 1.21.0 ones, even at capacity 4', () => {
    const { result, text, idOf } = setupTwo();
    act(() => result.current.pause(idOf('tea')));
    expect(text()).toBe('Paused');
    act(() => {
      result.current.adjust(idOf('tea'), 60_000);
    });
    expect(text()).toBe('Added 1 minute');
  });

  it('(2) with two the timer is named, and a start adds the count', () => {
    const { result, text, idOf } = setupTwo();
    act(() => {
      result.current.start({ label: 'rice', durationSeconds: 900 });
    });
    expect(text()).toBe('rice, 15 min, started. 2 timers.');
    act(() => result.current.pause(idOf('tea')));
    expect(text()).toBe('tea paused');
    act(() => result.current.resume(idOf('tea')));
    expect(text()).toBe('tea resumed');
    act(() => result.current.togglePause(idOf('tea')));
    expect(text()).toBe('tea paused');
    act(() => result.current.reset(idOf('tea')));
    expect(text()).toBe('tea reset');
    act(() => {
      result.current.adjust(idOf('tea'), 60_000);
    });
    expect(text()).toBe('Added 1 minute to tea');
    act(() => {
      result.current.adjust(idOf('tea'), -90_000);
    });
    expect(text()).toBe('Removed 1 min 30 s from tea');
    act(() => {
      result.current.clearLabel(idOf('tea'));
    });
    expect(text()).toBe('tea: label cleared');
    act(() => result.current.stop(idOf('rice')));
    expect(text()).toBe('rice stopped');
  });

  it('an id that is no longer set falls back to the unnamed text', () => {
    const { result, text } = setupTwo();
    act(() => {
      result.current.start({ label: 'rice', durationSeconds: 900 });
    });
    act(() => result.current.pause('gone'));
    expect(text()).toBe('Paused');
  });

  it('(3) two timers crossing 1:00 in one tick give one message', () => {
    const h = createHarness(undefined, { capacity: 4 });
    const spy = vi.fn();
    renderHook(() => useMinuteLeftAnnouncement(h.services.timer, spy), { wrapper: h.Wrapper });
    const { result } = renderHook(() => useTimerActions(), { wrapper: h.Wrapper });
    act(() => {
      result.current.start({ label: 'tea', durationSeconds: 180 });
      result.current.start({ label: 'rice', durationSeconds: 180 });
    });
    act(() => h.scheduler.advance(120_000));
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith('1 minute left: tea, rice');
  });

  it('a lone crossing among several names only that timer', () => {
    const h = createHarness(undefined, { capacity: 4 });
    const { result } = renderHook(() => useTimerActions(), { wrapper: h.Wrapper });
    const text = () => screen.getByTestId('live-announcer').textContent;
    act(() => {
      result.current.start({ label: 'tea', durationSeconds: 180 });
      result.current.start({ label: 'rice', durationSeconds: 900 });
    });
    act(() => h.scheduler.advance(120_000));
    expect(text()).toBe('1 minute left: tea');
  });
});
