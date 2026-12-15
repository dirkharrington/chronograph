import { describe, expect, it, vi } from 'vitest';
import { createFullscreenPort } from './fullscreen';

function makeDoc(
  over: { fullscreenEnabled?: boolean; fullscreenElement?: Element | null } = {},
  request: () => Promise<void> = () => Promise.resolve(),
  exit: () => Promise<void> = () => Promise.resolve(),
) {
  const requestFullscreen = vi.fn(request);
  const exitFullscreen = vi.fn(exit);
  const addEventListener = vi.fn();
  const removeEventListener = vi.fn();
  const doc = {
    ...over,
    documentElement: { requestFullscreen },
    exitFullscreen,
    addEventListener,
    removeEventListener,
  };
  return { doc, requestFullscreen, exitFullscreen, addEventListener, removeEventListener };
}

describe('createFullscreenPort', () => {
  it('available() is true only for fullscreenEnabled === true', () => {
    expect(createFullscreenPort(makeDoc({ fullscreenEnabled: true }).doc).available()).toBe(true);
    expect(createFullscreenPort(makeDoc({ fullscreenEnabled: false }).doc).available()).toBe(false);
    expect(createFullscreenPort(makeDoc().doc).available()).toBe(false);
  });

  it('request() calls requestFullscreen synchronously and resolves true on fulfilment', async () => {
    const d = makeDoc({ fullscreenEnabled: true });
    const p = createFullscreenPort(d.doc).request();
    expect(d.requestFullscreen).toHaveBeenCalledTimes(1);
    expect(d.requestFullscreen).toHaveBeenCalledWith({ navigationUI: 'hide' });
    await expect(p).resolves.toBe(true);
  });

  it('request() resolves false on rejection', async () => {
    const d = makeDoc({ fullscreenEnabled: true }, () => Promise.reject(new Error('no')));
    await expect(createFullscreenPort(d.doc).request()).resolves.toBe(false);
  });

  it('request() resolves false on a synchronous throw', async () => {
    const d = makeDoc({ fullscreenEnabled: true }, () => {
      throw new Error('boom');
    });
    await expect(createFullscreenPort(d.doc).request()).resolves.toBe(false);
  });

  it('request() calls nothing when not available', async () => {
    const d = makeDoc({ fullscreenEnabled: false });
    await expect(createFullscreenPort(d.doc).request()).resolves.toBe(false);
    expect(d.requestFullscreen).not.toHaveBeenCalled();
  });

  it('isActive() reflects fullscreenElement', () => {
    expect(createFullscreenPort(makeDoc({ fullscreenElement: null }).doc).isActive()).toBe(false);
    expect(createFullscreenPort(makeDoc().doc).isActive()).toBe(false);
    expect(createFullscreenPort(makeDoc({ fullscreenElement: document.body }).doc).isActive()).toBe(
      true,
    );
  });

  it('exit() exits once when active and swallows a rejection', async () => {
    const d = makeDoc({ fullscreenElement: document.body });
    await createFullscreenPort(d.doc).exit();
    expect(d.exitFullscreen).toHaveBeenCalledTimes(1);
    const r = makeDoc({ fullscreenElement: document.body }, undefined, () =>
      Promise.reject(new Error('no')),
    );
    await expect(createFullscreenPort(r.doc).exit()).resolves.toBeUndefined();
    expect(r.exitFullscreen).toHaveBeenCalledTimes(1);
  });

  it('exit() swallows a synchronous throw', async () => {
    const d = makeDoc({ fullscreenElement: document.body }, undefined, () => {
      throw new Error('boom');
    });
    await expect(createFullscreenPort(d.doc).exit()).resolves.toBeUndefined();
  });

  it('exit() calls nothing when not active', async () => {
    const d = makeDoc({ fullscreenElement: null });
    await createFullscreenPort(d.doc).exit();
    expect(d.exitFullscreen).not.toHaveBeenCalled();
  });

  it('onChange adds a fullscreenchange listener and returns its remover', () => {
    const d = makeDoc();
    const listener = vi.fn();
    const off = createFullscreenPort(d.doc).onChange(listener);
    expect(d.addEventListener).toHaveBeenCalledWith('fullscreenchange', listener);
    expect(d.removeEventListener).not.toHaveBeenCalled();
    off();
    expect(d.removeEventListener).toHaveBeenCalledWith('fullscreenchange', listener);
  });
});
