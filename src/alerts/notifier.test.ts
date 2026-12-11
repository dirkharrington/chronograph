import { createNotifier } from './notifier';

interface FakeNotification {
  title: string;
  options: NotificationOptions | undefined;
  onclick: (() => void) | null;
  close: ReturnType<typeof vi.fn>;
}

function makeCtor(opts: {
  permission?: NotificationPermission;
  throws?: boolean;
  request?: () => Promise<NotificationPermission>;
}) {
  const instances: FakeNotification[] = [];
  class Fake {
    static permission: NotificationPermission = opts.permission ?? 'granted';
    static requestPermission = vi.fn(opts.request ?? (() => Promise.resolve(Fake.permission)));
    title: string;
    options: NotificationOptions | undefined;
    onclick: (() => void) | null = null;
    close = vi.fn();
    constructor(title: string, options?: NotificationOptions) {
      if (opts.throws === true) throw new TypeError('Illegal constructor');
      this.title = title;
      this.options = options;
      instances.push(this);
    }
  }
  return { Ctor: Fake as unknown as typeof Notification, Fake, instances };
}

function makeRegistration() {
  const shown: unknown[][] = [];
  const open = [{ close: vi.fn() }, { close: vi.fn() }];
  const reg = {
    showNotification: vi.fn((...args: unknown[]) => {
      shown.push(args);
      return Promise.resolve();
    }),
    getNotifications: vi.fn(() => Promise.resolve(open)),
  };
  return { reg: reg as unknown as ServiceWorkerRegistration, raw: reg, shown, open };
}

const flush = () => new Promise<void>((r) => setTimeout(r, 0));

describe('createNotifier', () => {
  describe('permission and request', () => {
    it('reports unsupported without a Notification constructor', async () => {
      const n = createNotifier({
        NotificationCtor: undefined,
        getRegistration: vi.fn(),
        focusWindow: vi.fn(),
      });
      expect(n.permission()).toBe('unsupported');
      await expect(n.request()).resolves.toBe('unsupported');
    });

    it.each(['default', 'granted', 'denied'] as const)('reports %s', (p) => {
      const { Ctor } = makeCtor({ permission: p });
      const n = createNotifier({
        NotificationCtor: Ctor,
        getRegistration: vi.fn(),
        focusWindow: vi.fn(),
      });
      expect(n.permission()).toBe(p);
    });

    it('request returns the user choice', async () => {
      const { Ctor, Fake } = makeCtor({
        permission: 'default',
        request: () => Promise.resolve('granted'),
      });
      const n = createNotifier({
        NotificationCtor: Ctor,
        getRegistration: vi.fn(),
        focusWindow: vi.fn(),
      });
      await expect(n.request()).resolves.toBe('granted');
      expect(Fake.requestPermission).toHaveBeenCalledOnce();
    });

    it('request falls back to the current permission if the prompt fails', async () => {
      const { Ctor } = makeCtor({
        permission: 'denied',
        request: () => Promise.reject(new Error('blocked')),
      });
      const n = createNotifier({
        NotificationCtor: Ctor,
        getRegistration: vi.fn(),
        focusWindow: vi.fn(),
      });
      await expect(n.request()).resolves.toBe('denied');
    });
  });

  describe('show', () => {
    it('strips format characters and caps title and body, via the constructor', () => {
      const { Ctor, instances } = makeCtor({});
      const n = createNotifier({
        NotificationCtor: Ctor,
        getRegistration: vi.fn(),
        focusWindow: vi.fn(),
      });
      n.show('te\u202Ea', 'x'.repeat(200));
      expect(instances[0]?.title).toBe('tea');
      expect(instances[0]?.options?.body).toBe(`${'x'.repeat(39)}\u2026`);
    });

    it('turns a title or body that strips to nothing into an empty string', () => {
      const { Ctor, instances } = makeCtor({});
      const n = createNotifier({
        NotificationCtor: Ctor,
        getRegistration: vi.fn(),
        focusWindow: vi.fn(),
      });
      n.show('\u202E', '\u200B');
      expect(instances[0]?.title).toBe('');
      expect(instances[0]?.options?.body).toBe('');
    });

    it('applies the same limits on the service worker route', async () => {
      const { Ctor } = makeCtor({ throws: true });
      const { reg, shown } = makeRegistration();
      const n = createNotifier({
        NotificationCtor: Ctor,
        getRegistration: () => Promise.resolve(reg),
        focusWindow: vi.fn(),
      });
      n.show('te\u202Ea', 'y'.repeat(200));
      await flush();
      expect(shown[0]?.[0]).toBe('tea');
      expect(shown[0]?.[1]).toMatchObject({ body: `${'y'.repeat(39)}\u2026` });
    });

    it.each(['default', 'denied'] as const)('does nothing when permission is %s', (p) => {
      const { Ctor, instances } = makeCtor({ permission: p });
      const getRegistration = vi.fn();
      const n = createNotifier({ NotificationCtor: Ctor, getRegistration, focusWindow: vi.fn() });
      n.show("Time's up", 'Tea');
      expect(instances).toHaveLength(0);
      expect(getRegistration).not.toHaveBeenCalled();
    });

    it('does nothing without a constructor', () => {
      const getRegistration = vi.fn();
      const n = createNotifier({
        NotificationCtor: undefined,
        getRegistration,
        focusWindow: vi.fn(),
      });
      n.show('a', 'b');
      expect(getRegistration).not.toHaveBeenCalled();
    });

    it('creates a sticky notification tagged chronograph', () => {
      const { Ctor, instances } = makeCtor({});
      const n = createNotifier({
        NotificationCtor: Ctor,
        getRegistration: vi.fn(),
        focusWindow: vi.fn(),
      });
      n.show("Time's up", 'Tea');
      expect(instances[0]?.title).toBe("Time's up");
      expect(instances[0]?.options).toEqual({
        body: 'Tea',
        tag: 'chronograph',
        requireInteraction: true,
      });
    });

    it('clicking focuses the window and closes the notification', () => {
      const { Ctor, instances } = makeCtor({});
      const focusWindow = vi.fn();
      const n = createNotifier({ NotificationCtor: Ctor, getRegistration: vi.fn(), focusWindow });
      n.show('a', 'b');
      instances[0]?.onclick?.();
      expect(focusWindow).toHaveBeenCalledOnce();
      expect(instances[0]?.close).toHaveBeenCalledOnce();
    });

    it('falls back to the service worker registration when the constructor throws', async () => {
      const { Ctor } = makeCtor({ throws: true });
      const { reg, shown } = makeRegistration();
      const n = createNotifier({
        NotificationCtor: Ctor,
        getRegistration: () => Promise.resolve(reg),
        focusWindow: vi.fn(),
      });
      n.show("Time's up", 'Tea');
      await flush();
      expect(shown).toEqual([
        ["Time's up", { body: 'Tea', tag: 'chronograph', requireInteraction: true }],
      ]);
    });

    it('survives a missing registration', async () => {
      const { Ctor } = makeCtor({ throws: true });
      const n = createNotifier({
        NotificationCtor: Ctor,
        getRegistration: () => Promise.resolve(undefined),
        focusWindow: vi.fn(),
      });
      expect(() => n.show('a', 'b')).not.toThrow();
      await flush();
    });

    it('survives a failing registration lookup', async () => {
      const { Ctor } = makeCtor({ throws: true });
      const n = createNotifier({
        NotificationCtor: Ctor,
        getRegistration: () => Promise.reject(new Error('no sw')),
        focusWindow: vi.fn(),
      });
      expect(() => n.show('a', 'b')).not.toThrow();
      await flush();
    });
  });

  describe('close', () => {
    it('closes the notification it created, once', () => {
      const { Ctor, instances } = makeCtor({});
      const getRegistration = vi.fn();
      const n = createNotifier({ NotificationCtor: Ctor, getRegistration, focusWindow: vi.fn() });
      n.show('a', 'b');
      n.close();
      n.close();
      expect(instances[0]?.close).toHaveBeenCalledOnce();
      expect(getRegistration).not.toHaveBeenCalled();
    });

    it('is a no-op when nothing was shown', () => {
      const getRegistration = vi.fn();
      const n = createNotifier({
        NotificationCtor: undefined,
        getRegistration,
        focusWindow: vi.fn(),
      });
      n.close();
      expect(getRegistration).not.toHaveBeenCalled();
    });

    it('closes notifications shown through the registration', async () => {
      const { Ctor } = makeCtor({ throws: true });
      const { reg, raw, open } = makeRegistration();
      const n = createNotifier({
        NotificationCtor: Ctor,
        getRegistration: () => Promise.resolve(reg),
        focusWindow: vi.fn(),
      });
      n.show('a', 'b');
      await flush();
      n.close();
      await flush();
      expect(raw.getNotifications).toHaveBeenCalledWith({ tag: 'chronograph' });
      expect(open.every((o) => o.close.mock.calls.length === 1)).toBe(true);
      n.close();
      await flush();
      expect(raw.getNotifications).toHaveBeenCalledOnce();
    });

    it('tolerates a missing registration or a failing lookup when closing', async () => {
      const { Ctor } = makeCtor({ throws: true });
      const lookups = [() => Promise.resolve(undefined), () => Promise.reject(new Error('gone'))];
      for (const lookup of lookups) {
        const n = createNotifier({
          NotificationCtor: Ctor,
          getRegistration: lookup,
          focusWindow: vi.fn(),
        });
        n.show('a', 'b');
        await flush();
        expect(() => n.close()).not.toThrow();
        await flush();
      }
    });

    it('a later successful constructor show resets the service worker route', async () => {
      const { Ctor, Fake } = makeCtor({});
      const { reg, raw } = makeRegistration();
      let throwNext = true;
      const Flaky = class extends Fake {
        constructor(title: string, options?: NotificationOptions) {
          if (throwNext) throw new TypeError('Illegal constructor');
          super(title, options);
        }
      };
      const n = createNotifier({
        NotificationCtor: Flaky as unknown as typeof Notification,
        getRegistration: () => Promise.resolve(reg),
        focusWindow: vi.fn(),
      });
      void Ctor;
      n.show('a', 'b');
      await flush();
      throwNext = false;
      n.show('a', 'b');
      n.close();
      await flush();
      expect(raw.getNotifications).not.toHaveBeenCalled();
    });
  });
});
