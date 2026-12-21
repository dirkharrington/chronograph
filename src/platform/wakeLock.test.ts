import { describe, expect, it, vi } from 'vitest';
import { createWakeLockPort } from './wakeLock';

function makeSentinel(release: () => Promise<void> = () => Promise.resolve()) {
  return { released: false, release: vi.fn(release) };
}

function makeNav() {
  const resolvers: Array<{
    ok: (s: ReturnType<typeof makeSentinel>) => void;
    fail: (e: unknown) => void;
  }> = [];
  const request = vi.fn(
    (type: 'screen') =>
      new Promise<ReturnType<typeof makeSentinel>>((ok, fail) => {
        void type;
        resolvers.push({ ok, fail });
      }),
  );
  return { nav: { wakeLock: { request } }, request, resolvers };
}

const flush = async (): Promise<void> => {
  await Promise.resolve();
  await Promise.resolve();
};

describe('createWakeLockPort', () => {
  it('(1) available() needs a request function', () => {
    expect(createWakeLockPort(makeNav().nav).available()).toBe(true);
    expect(createWakeLockPort({}).available()).toBe(false);
    expect(createWakeLockPort({ wakeLock: {} as never }).available()).toBe(false);
  });

  it('(2) acquire requests synchronously and resolves true on fulfilment', async () => {
    const { nav, request, resolvers } = makeNav();
    const port = createWakeLockPort(nav);
    const p = port.acquire();
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith('screen');
    expect(port.isHeld()).toBe(false);
    resolvers[0]!.ok(makeSentinel());
    await expect(p).resolves.toBe(true);
    expect(port.isHeld()).toBe(true);
  });

  it('(2) rejection and a synchronous throw resolve false', async () => {
    const { nav, resolvers } = makeNav();
    const port = createWakeLockPort(nav);
    const p = port.acquire();
    resolvers[0]!.fail(new Error('NotAllowedError'));
    await expect(p).resolves.toBe(false);
    expect(port.isHeld()).toBe(false);
    const throwing = createWakeLockPort({
      wakeLock: {
        request: () => {
          throw new Error('boom');
        },
      },
    });
    await expect(throwing.acquire()).resolves.toBe(false);
    expect(throwing.isHeld()).toBe(false);
  });

  it('(2) not available: never requests and resolves false', async () => {
    await expect(createWakeLockPort({}).acquire()).resolves.toBe(false);
  });

  it('(3) held: no second request; a browser release allows a new one', async () => {
    const { nav, request, resolvers } = makeNav();
    const port = createWakeLockPort(nav);
    const first = port.acquire();
    const sentinel = makeSentinel();
    resolvers[0]!.ok(sentinel);
    await first;
    await expect(port.acquire()).resolves.toBe(true);
    expect(request).toHaveBeenCalledTimes(1);
    // Stands in for the browser hiding the tab, which sets released on the sentinel without calling release().
    (sentinel as { released: boolean }).released = true;
    expect(port.isHeld()).toBe(false);
    void port.acquire();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('(4) concurrent acquires share one request', async () => {
    const { nav, request, resolvers } = makeNav();
    const port = createWakeLockPort(nav);
    const a = port.acquire();
    const b = port.acquire();
    expect(request).toHaveBeenCalledTimes(1);
    resolvers[0]!.ok(makeSentinel());
    await expect(Promise.all([a, b])).resolves.toEqual([true, true]);
  });

  it('(5) release before fulfilment releases on fulfilment; acquire again keeps it', async () => {
    const { nav, resolvers } = makeNav();
    const port = createWakeLockPort(nav);
    const p = port.acquire();
    // The request has not settled yet: resolvers are only called below.
    void port.release();
    const s = makeSentinel();
    resolvers[0]!.ok(s);
    await expect(p).resolves.toBe(false);
    expect(s.release).toHaveBeenCalledTimes(1);
    expect(port.isHeld()).toBe(false);

    const again = port.acquire();
    void port.release();
    const q = port.acquire();
    const s2 = makeSentinel();
    resolvers[1]!.ok(s2);
    await expect(Promise.all([again, q])).resolves.toEqual([true, true]);
    expect(s2.release).not.toHaveBeenCalled();
    expect(port.isHeld()).toBe(true);
  });

  it('(6) release while held calls the sentinel once; errors are swallowed', async () => {
    // A fulfilled, a rejected and a synchronously throwing release must all end the same way.
    for (const impl of [
      () => Promise.resolve(),
      () => Promise.reject(new Error('x')),
      () => {
        throw new Error('y');
      },
    ]) {
      const { nav, resolvers } = makeNav();
      const port = createWakeLockPort(nav);
      const p = port.acquire();
      const s = makeSentinel(impl);
      resolvers[0]!.ok(s);
      await p;
      await expect(port.release()).resolves.toBeUndefined();
      expect(s.release).toHaveBeenCalledTimes(1);
      expect(port.isHeld()).toBe(false);
    }
  });

  it('(6) release with nothing held, or a browser-released sentinel, calls nothing', async () => {
    const { nav, resolvers } = makeNav();
    const port = createWakeLockPort(nav);
    await expect(port.release()).resolves.toBeUndefined();
    const p = port.acquire();
    const s = makeSentinel();
    resolvers[0]!.ok(s);
    await p;
    // The browser already released it (tab hidden), so the port must not call release() again.
    (s as { released: boolean }).released = true;
    await port.release();
    expect(s.release).not.toHaveBeenCalled();
    await flush();
  });

  it('(7) never touches the console', async () => {
    const spies = [vi.spyOn(console, 'error'), vi.spyOn(console, 'warn')];
    const { nav, resolvers } = makeNav();
    const port = createWakeLockPort(nav);
    const p = port.acquire();
    resolvers[0]!.fail(new Error('x'));
    await p;
    await port.release();
    spies.forEach((s) => expect(s).not.toHaveBeenCalled());
    spies.forEach((s) => s.mockRestore());
  });
});
