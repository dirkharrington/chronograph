import { describe, expect, it, vi } from 'vitest';
import { manifest as realManifest, type AssetManifest } from '../assets/assets';
import {
  createAudioService,
  volumeToGain,
  type AudioContextLike,
  type AudioSessionPolicy,
  type AudioService,
  type OfflineAudioContextLike,
  type SynthRecipe,
} from './audioService';

class FakeBuffer {
  readonly data: Float32Array[];
  constructor(
    readonly numberOfChannels: number,
    readonly length: number,
    readonly sampleRate: number,
    fill = 0,
  ) {
    this.data = Array.from({ length: numberOfChannels }, () => new Float32Array(length).fill(fill));
  }
  getChannelData(channel: number): Float32Array {
    return this.data[channel] as Float32Array;
  }
}

class FakeSource {
  buffer: FakeBuffer | null = null;
  loop = false;
  onended: (() => void) | null = null;
  started = false;
  stopped = false;
  disconnected = false;
  connectedTo: unknown = null;
  connect(node: unknown): void {
    this.connectedTo = node;
  }
  disconnect(): void {
    this.disconnected = true;
  }
  start(): void {
    this.started = true;
  }
  stop(): void {
    this.stopped = true;
  }
}

class FakeGain {
  readonly gain = { value: 1 };
  disconnected = false;
  connectedTo: unknown = null;
  connect(node: unknown): void {
    this.connectedTo = node;
  }
  disconnect(): void {
    this.disconnected = true;
  }
}

interface FakeContext extends AudioContextLike {
  state: 'suspended' | 'running' | 'closed' | 'interrupted';
  sources: FakeSource[];
  gains: FakeGain[];
  resume: ReturnType<typeof vi.fn<() => Promise<void>>>;
}

function makeContext(
  options: { stateAfterResume?: FakeContext['state']; resumeFails?: boolean } = {},
) {
  const ctx = {
    state: 'suspended',
    currentTime: 0,
    sampleRate: 1000,
    destination: { name: 'destination' } as unknown as AudioNode,
    sources: [] as FakeSource[],
    gains: [] as FakeGain[],
    resume: vi.fn<() => Promise<void>>(() => {
      if (options.resumeFails === true) return Promise.reject(new Error('blocked'));
      ctx.state = options.stateAfterResume ?? 'running';
      return Promise.resolve();
    }),
    createGain() {
      const g = new FakeGain();
      ctx.gains.push(g);
      return g as unknown as GainNode;
    },
    createBufferSource() {
      const s = new FakeSource();
      ctx.sources.push(s);
      return s as unknown as AudioBufferSourceNode;
    },
    createBuffer: (channels: number, length: number, rate: number) =>
      new FakeBuffer(channels, length, rate) as unknown as AudioBuffer,
    decodeAudioData: vi.fn((data: ArrayBuffer) =>
      Promise.resolve(new FakeBuffer(2, data.byteLength, 1000, 0.5) as unknown as AudioBuffer),
    ),
  };
  return ctx as unknown as FakeContext;
}

const manifest: AssetManifest = {
  defaults: { soundId: 'chime', backgroundId: 'plain' },
  sounds: [
    { id: 'chime', title: 'Chime', loopGapMs: 800, source: { kind: 'synth', recipe: 'chime' } },
    { id: 'glass', title: 'Glass', loopGapMs: 700, source: { kind: 'file', url: '/glass.mp3' } },
    { id: 'ghost', title: 'Ghost', loopGapMs: 0, source: { kind: 'synth', recipe: 'missing' } },
  ],
  backgrounds: [],
  credits: [],
};

// The 'ghost' sound in the manifest names a recipe that is deliberately absent here, to exercise the fallback.
const recipe: SynthRecipe = { durationMs: 500, render: vi.fn() };

function setup(
  options: {
    ctx?: FakeContext | null;
    session?: { claim: () => void; release: () => void };
    sessionPolicy?: AudioSessionPolicy;
    fetchSound?: (url: string) => Promise<ArrayBuffer>;
  } = {},
) {
  const ctx = options.ctx === undefined ? makeContext() : options.ctx;
  const offline = vi.fn((frames: number, rate: number): OfflineAudioContextLike => ({
    sampleRate: rate,
    destination: {} as AudioNode,
    createOscillator: vi.fn(),
    createGain: vi.fn(),
    startRendering: () =>
      Promise.resolve(new FakeBuffer(1, frames, rate, 0.25) as unknown as AudioBuffer),
  }));
  const fetchSound = vi.fn(options.fetchSound ?? (() => Promise.resolve(new ArrayBuffer(50))));
  const createContext = vi.fn(() => ctx);
  const service: AudioService = createAudioService({
    createContext,
    createOfflineContext: offline,
    ...(options.session === undefined ? {} : { session: options.session }),
    ...(options.sessionPolicy === undefined ? {} : { sessionPolicy: options.sessionPolicy }),
    fetchSound,
    manifest,
    recipes: { chime: recipe },
  });
  return { ctx: ctx as FakeContext, service, offline, fetchSound, createContext };
}

/** The last non-silent source (the silent unlock source is created first). */
const playing = (ctx: FakeContext): FakeSource[] => ctx.sources.slice(1);

describe('volumeToGain', () => {
  it('squares the fraction and clamps', () => {
    expect(volumeToGain(100)).toBe(1);
    expect(volumeToGain(50)).toBe(0.25);
    expect(volumeToGain(250)).toBe(1);
    expect(volumeToGain(-5)).toBe(0);
    expect(volumeToGain(Number.NaN)).toBe(0);
  });
});

describe('status and unlock', () => {
  it('starts locked, unlocks on a gesture and tells subscribers once', async () => {
    const { service, ctx, createContext } = setup();
    const listener = vi.fn();
    const off = service.subscribe(listener);
    expect(service.getStatus()).toBe('locked');
    await service.unlock();
    expect(service.getStatus()).toBe('ready');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(ctx.sources).toHaveLength(1);
    expect(ctx.sources[0]?.started).toBe(true);
    expect(ctx.gains[0]?.gain.value).toBe(0);
    await service.unlock(); // reuses the context, no second notification
    expect(createContext).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledTimes(1);
    off();
    expect(off).not.toThrow();
  });

  it('stops notifying after unsubscribe', async () => {
    const { service } = setup();
    const listener = vi.fn();
    service.subscribe(listener)();
    await service.unlock();
    expect(listener).not.toHaveBeenCalled();
  });

  it('is unsupported when there is no AudioContext, and stays so', async () => {
    const { service, createContext } = setup({ ctx: null });
    await service.unlock();
    expect(service.getStatus()).toBe('unsupported');
    await service.unlock();
    expect(createContext).toHaveBeenCalledTimes(1);
    await expect(service.startLoop('chime', 70)).resolves.toBeUndefined();
    await expect(service.preview('chime', 70)).resolves.toBeUndefined();
    expect(service.getStatus()).toBe('unsupported');
  });

  it('stays locked when resume is refused', async () => {
    const { service, ctx } = setup({ ctx: makeContext({ resumeFails: true }) });
    await service.unlock();
    expect(service.getStatus()).toBe('locked');
    expect(ctx.sources).toHaveLength(1); // the silent source was still started inside the gesture
  });

  it('stays locked when resume throws synchronously', async () => {
    const ctx = makeContext();
    ctx.resume.mockImplementation(() => {
      throw new Error('invalid state');
    });
    const { service } = setup({ ctx });
    await service.unlock();
    expect(service.getStatus()).toBe('locked');
  });

  it('starts the silent source and resume() synchronously, before any await', () => {
    const order: string[] = [];
    const ctx = makeContext();
    const createBufferSource = ctx.createBufferSource.bind(ctx);
    ctx.createBufferSource = () => {
      order.push('silent source');
      return createBufferSource();
    };
    ctx.resume.mockImplementation(() => {
      order.push('resume');
      ctx.state = 'running';
      return Promise.resolve();
    });
    const { service } = setup({ ctx });
    const done = service.unlock();
    // No await has happened yet: all of this ran inside the gesture.
    expect(order).toEqual(['silent source', 'resume']);
    expect(ctx.sources[0]?.started).toBe(true);
    return done;
  });

  it('resumes again when iOS interrupted a ready context, without a second notification', async () => {
    const { service, ctx } = setup();
    const listener = vi.fn();
    service.subscribe(listener);
    await service.unlock();
    ctx.state = 'interrupted';
    await service.unlock();
    expect(ctx.resume).toHaveBeenCalledTimes(2);
    expect(ctx.state).toBe('running');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('creates a new context when the old one was closed', async () => {
    const { service, ctx, createContext } = setup();
    await service.unlock();
    ctx.state = 'closed';
    await service.unlock();
    expect(createContext).toHaveBeenCalledTimes(2);
  });

  it('stays locked when the context does not reach running', async () => {
    const { service } = setup({ ctx: makeContext({ stateAfterResume: 'interrupted' }) });
    await service.unlock();
    expect(service.getStatus()).toBe('locked');
  });
});

describe('startLoop', () => {
  it('remembers a loop while locked and starts it on unlock', async () => {
    const { service, ctx } = setup();
    await service.startLoop('chime', 100);
    expect(ctx.sources).toHaveLength(0);
    await service.unlock();
    const [loop] = playing(ctx);
    expect(loop?.loop).toBe(true);
    expect(loop?.started).toBe(true);
    expect(loop?.connectedTo).toBe(ctx.gains[1]);
    expect(ctx.gains[1]?.connectedTo).toBe(ctx.destination);
    expect(ctx.gains[1]?.gain.value).toBe(1);
  });

  it('keeps a remembered loop while the context refuses to run, then plays it later', async () => {
    const { service, ctx } = setup();
    await service.startLoop('chime', 70);
    ctx.resume.mockRejectedValueOnce(new Error('blocked'));
    await service.unlock();
    expect(playing(ctx)).toHaveLength(0);
    await service.unlock();
    expect(playing(ctx)).toHaveLength(2); // the retry added a second silent source, then the loop
  });

  it('builds sound + gap: synth from the recipe, file decoded, both cached', async () => {
    const { service, ctx, offline, fetchSound } = setup();
    await service.unlock();
    await service.startLoop('chime', 70);
    expect(offline).toHaveBeenCalledWith(500, 1000); // 500 ms at 1000 Hz
    const synthLoop = playing(ctx)[0]?.buffer;
    expect(synthLoop?.length).toBe(500 + 800);
    expect(synthLoop?.getChannelData(0)[0]).toBe(0.25);
    expect(synthLoop?.getChannelData(0)[1299]).toBe(0);

    await service.startLoop('glass', 70);
    expect(fetchSound).toHaveBeenCalledWith('/glass.mp3');
    const fileLoop = playing(ctx)[1]?.buffer;
    expect(fileLoop?.length).toBe(50 + 700);
    expect(fileLoop?.numberOfChannels).toBe(2);
    expect(fileLoop?.getChannelData(1)[49]).toBe(0.5);

    await service.startLoop('chime', 70); // cached buffers
    await service.startLoop('glass', 70);
    expect(offline).toHaveBeenCalledTimes(1);
    expect(fetchSound).toHaveBeenCalledTimes(1);
  });

  it('replaces a ringing loop', async () => {
    const { service, ctx } = setup();
    await service.unlock();
    await service.startLoop('chime', 70);
    await service.startLoop('glass', 70);
    const [first, second] = playing(ctx);
    expect(first?.stopped).toBe(true);
    expect(first?.disconnected).toBe(true);
    expect(second?.stopped).toBe(false);
  });

  it('falls back to the default sound for an unknown id or a missing recipe', async () => {
    const { service, ctx, fetchSound } = setup();
    await service.unlock();
    await service.startLoop('nope', 70);
    await service.startLoop('ghost', 70);
    const [a, b] = playing(ctx);
    expect(a?.loop).toBe(true);
    expect(a?.buffer?.length).toBe(500 + 800); // chime with its own gap, not ghost's 0
    expect(b?.buffer?.length).toBe(500 + 800);
    expect(a?.stopped).toBe(true);
    expect(fetchSound).not.toHaveBeenCalled();
    expect(service.getStatus()).toBe('ready');
  });

  it('falls back at the same volume when fetchSound rejects, and retries the file next time', async () => {
    let calls = 0;
    const { service, ctx, fetchSound } = setup({
      fetchSound: () =>
        ++calls === 1 ? Promise.reject(new Error('offline')) : Promise.resolve(new ArrayBuffer(10)),
    });
    await service.unlock();
    await service.startLoop('glass', 100);
    const [fallback] = playing(ctx);
    expect(fallback?.loop).toBe(true);
    expect(fallback?.buffer?.length).toBe(1300);
    expect(ctx.gains[1]?.gain.value).toBe(1);
    await service.startLoop('glass', 100);
    expect(fetchSound).toHaveBeenCalledTimes(2);
    expect(playing(ctx)[1]?.buffer?.length).toBe(10 + 700);
  });

  it('falls back when decodeAudioData rejects', async () => {
    const { service, ctx } = setup();
    ctx.decodeAudioData = () => Promise.reject(new Error('bad data'));
    await service.unlock();
    await service.startLoop('glass', 50);
    expect(playing(ctx)).toHaveLength(1);
    expect(playing(ctx)[0]?.buffer?.length).toBe(1300);
    expect(ctx.gains[1]?.gain.value).toBe(0.25);
  });

  it('starts the fallback when unlock() runs a remembered loop of a failing file', async () => {
    const { service, ctx } = setup({ fetchSound: () => Promise.reject(new Error('offline')) });
    await service.startLoop('glass', 70);
    expect(ctx.sources).toHaveLength(0);
    await service.unlock();
    expect(playing(ctx)).toHaveLength(1);
    expect(playing(ctx)[0]?.buffer?.length).toBe(1300);
  });

  it('plays nothing and does not reject when the default also fails to render', async () => {
    const { service, ctx, offline } = setup({
      fetchSound: () => Promise.reject(new Error('offline')),
    });
    offline.mockImplementation(() => {
      throw new Error('render failed');
    });
    await service.unlock();
    await expect(service.startLoop('glass', 70)).resolves.toBeUndefined();
    await expect(service.startLoop('chime', 70)).resolves.toBeUndefined();
    expect(playing(ctx)).toHaveLength(0);
    expect(service.getStatus()).toBe('ready');
  });

  it('starts nothing when stop() comes before the file rejects', async () => {
    let fail: (e: Error) => void = () => undefined;
    const { service, ctx } = setup({
      fetchSound: () => new Promise<ArrayBuffer>((_, r) => (fail = r)),
    });
    await service.unlock();
    const started = service.startLoop('glass', 70);
    service.stop();
    fail(new Error('offline'));
    await started;
    expect(playing(ctx)).toHaveLength(0);
  });

  it('starts nothing when stop() comes while the default is still rendering', async () => {
    let fail: (e: Error) => void = () => undefined;
    let finish: (b: AudioBuffer) => void = () => undefined;
    const { service, ctx, offline } = setup({
      fetchSound: () => new Promise<ArrayBuffer>((_, r) => (fail = r)),
    });
    offline.mockImplementationOnce((_frames: number, rate: number) => ({
      sampleRate: rate,
      destination: {} as AudioNode,
      createOscillator: vi.fn(),
      createGain: vi.fn(),
      startRendering: () => new Promise<AudioBuffer>((r) => (finish = r)),
    }));
    await service.unlock();
    const started = service.startLoop('glass', 70);
    fail(new Error('offline'));
    await vi.waitFor(() => {
      expect(offline).toHaveBeenCalled();
    });
    service.stop();
    finish(new FakeBuffer(1, 500, 1000) as unknown as AudioBuffer);
    await started;
    expect(playing(ctx)).toHaveLength(0);
  });

  it('plays only the second of two starts when the first rejects late', async () => {
    let fail: (e: Error) => void = () => undefined;
    const { service, ctx } = setup({
      fetchSound: () => new Promise<ArrayBuffer>((_, r) => (fail = r)),
    });
    await service.unlock();
    const first = service.startLoop('glass', 70);
    await service.startLoop('chime', 70);
    fail(new Error('offline'));
    await first;
    expect(playing(ctx)).toHaveLength(1);
    expect(playing(ctx)[0]?.stopped).toBe(false);
  });

  it('drops a loop whose sound finished loading after stop()', async () => {
    let release: (b: ArrayBuffer) => void = () => undefined;
    const { service, ctx } = setup({
      fetchSound: () => new Promise<ArrayBuffer>((r) => (release = r)),
    });
    await service.unlock();
    const started = service.startLoop('glass', 70);
    service.stop();
    release(new ArrayBuffer(10));
    await started;
    expect(playing(ctx)).toHaveLength(0);
  });

  it('keeps only the newest of two overlapping starts', async () => {
    let release: (b: ArrayBuffer) => void = () => undefined;
    const { service, ctx } = setup({
      fetchSound: () => new Promise<ArrayBuffer>((r) => (release = r)),
    });
    await service.unlock();
    const slow = service.startLoop('glass', 70);
    const fast = service.startLoop('chime', 70);
    await fast;
    release(new ArrayBuffer(10));
    await slow;
    expect(playing(ctx)).toHaveLength(1);
    expect(playing(ctx)[0]?.buffer?.length).toBe(1300);
  });

  it('asks an interrupted context to resume when a loop starts, and tolerates a refusal', async () => {
    const { service, ctx } = setup();
    await service.unlock();
    ctx.state = 'interrupted';
    ctx.resume.mockImplementation(() => Promise.reject(new Error('blocked')));
    await service.startLoop('chime', 70);
    expect(ctx.resume).toHaveBeenCalledTimes(2);
    expect(playing(ctx)).toHaveLength(1);
  });
});

describe('preview', () => {
  it('unlocks first when locked, then plays once without looping or a gap', async () => {
    const { service, ctx } = setup();
    await service.preview('chime', 50);
    expect(service.getStatus()).toBe('ready');
    const [p] = playing(ctx);
    expect(p?.loop).toBe(false);
    expect(p?.buffer?.length).toBe(500);
    expect(ctx.gains[1]?.gain.value).toBe(0.25);
  });

  it('plays straight away when already unlocked', async () => {
    const { service, ctx } = setup();
    await service.unlock();
    await service.preview('chime', 100);
    expect(ctx.resume).toHaveBeenCalledTimes(1);
    expect(playing(ctx)).toHaveLength(1);
  });

  it('starts the silent source synchronously in the click, before the preview awaits', () => {
    const { service, ctx } = setup();
    const done = service.preview('chime', 50);
    expect(ctx.resume).toHaveBeenCalledTimes(1);
    expect(ctx.sources).toHaveLength(1);
    expect(ctx.sources[0]?.started).toBe(true);
    return done;
  });

  it('does nothing when the context refuses to unlock', async () => {
    const { service, ctx } = setup({ ctx: makeContext({ resumeFails: true }) });
    await service.preview('chime', 50);
    expect(ctx.sources).toHaveLength(1); // only the silent source
  });

  it('cancels an earlier preview and leaves a ringing loop alone', async () => {
    const { service, ctx } = setup();
    await service.unlock();
    await service.startLoop('chime', 70);
    await service.preview('glass', 70);
    await service.preview('chime', 70);
    const [loop, first, second] = playing(ctx);
    expect(loop?.stopped).toBe(false);
    expect(first?.stopped).toBe(true);
    expect(second?.stopped).toBe(false);
  });

  it('does nothing for an unknown sound or a failing file (no fallback)', async () => {
    const { service, ctx } = setup({ fetchSound: () => Promise.reject(new Error('offline')) });
    await service.unlock();
    await service.preview('nope', 70);
    await expect(service.preview('glass', 70)).resolves.toBeUndefined();
    expect(playing(ctx)).toHaveLength(0);
  });

  it('drops a preview that was superseded while loading', async () => {
    let release: (b: ArrayBuffer) => void = () => undefined;
    const { service, ctx } = setup({
      fetchSound: () => new Promise<ArrayBuffer>((r) => (release = r)),
    });
    await service.unlock();
    const slow = service.preview('glass', 70);
    await service.preview('chime', 70);
    release(new ArrayBuffer(10));
    await slow;
    expect(playing(ctx)).toHaveLength(1);
  });

  it('forgets the preview when it ends, but not when it was already replaced', async () => {
    const { service, ctx } = setup();
    await service.unlock();
    await service.preview('chime', 70);
    await service.preview('glass', 70);
    const [first, second] = playing(ctx);
    first?.onended?.(); // stale: the second preview is current
    service.setVolume(0);
    expect(ctx.gains[2]?.gain.value).toBe(0);
    second?.onended?.();
    ctx.gains[2]!.gain.value = 0.9;
    service.setVolume(100); // nothing playing now
    expect(ctx.gains[2]?.gain.value).toBe(0.9);
  });
});

describe('setVolume and stop', () => {
  it('applies the volume to the loop and the preview', async () => {
    const { service, ctx } = setup();
    await service.unlock();
    service.setVolume(10); // nothing playing yet
    await service.startLoop('chime', 70);
    await service.preview('glass', 70);
    service.setVolume(50);
    expect(ctx.gains[1]?.gain.value).toBe(0.25);
    expect(ctx.gains[2]?.gain.value).toBe(0.25);
  });

  it('stop() ends the loop, the preview and a remembered loop', async () => {
    const { service, ctx } = setup();
    await service.startLoop('chime', 70); // remembered
    service.stop();
    await service.unlock();
    expect(playing(ctx)).toHaveLength(0);
    await service.startLoop('chime', 70);
    await service.preview('glass', 70);
    service.stop();
    expect(playing(ctx).every((s) => s.stopped && s.disconnected)).toBe(true);
    service.stop(); // idempotent
  });
});

describe('manifest and recipes', () => {
  it('every synth sound in the shipped manifest has a recipe', async () => {
    const { synthRecipes } = await import('./synthRecipes');
    const synth = realManifest.sounds.filter((s) => s.source.kind === 'synth');
    expect(synth.length).toBeGreaterThanOrEqual(2);
    for (const s of synth) {
      if (s.source.kind === 'synth')
        expect(Object.hasOwn(synthRecipes, s.source.recipe)).toBe(true);
    }
  });
});

/** One ordered log for the context, its sources and the session port. */
function logged(
  options: {
    policy?: AudioSessionPolicy;
    ctx?: FakeContext | null;
    stateAfterResume?: FakeContext['state'];
  } = {},
) {
  const log: string[] = [];
  const ctx = options.ctx === undefined ? makeContext(options) : options.ctx;
  if (ctx !== null) {
    const createSource = ctx.createBufferSource.bind(ctx);
    ctx.createBufferSource = () => {
      const source = createSource() as unknown as FakeSource;
      const start = source.start.bind(source);
      source.start = () => {
        const kind =
          source.buffer?.length === 1
            ? 'silent source'
            : source.loop
              ? 'loop start'
              : 'preview start';
        log.push(kind);
        start();
      };
      return source as unknown as AudioBufferSourceNode;
    };
    const resume = ctx.resume.getMockImplementation() as () => Promise<void>;
    ctx.resume.mockImplementation(() => {
      log.push('resume');
      return resume();
    });
  }
  const session = { claim: () => log.push('claim'), release: () => log.push('release') };
  const made = setup({
    ctx,
    session,
    ...(options.policy === undefined ? {} : { sessionPolicy: options.policy }),
  });
  made.createContext.mockImplementation(() => {
    log.push('createContext');
    return ctx;
  });
  return { ...made, log, session };
}

describe('audio session (on-sound)', () => {
  it('leaves the session alone when idle, and claims for a preview (positive control)', async () => {
    const { service, log } = logged();
    await service.unlock();
    expect(log).toEqual(['createContext', 'silent source', 'resume']);
    await service.preview('chime', 50);
    expect(log).toContain('claim');
  });

  it('claims before the loop starts, and resumes an interrupted context after the claim', async () => {
    const { service, log, ctx } = logged();
    await service.unlock();
    log.length = 0;
    await service.startLoop('chime', 70);
    expect(log).toEqual(['claim', 'loop start']);
    service.stop();
    expect(log).toEqual(['claim', 'loop start', 'release']);
    service.stop();
    expect(log).toHaveLength(3);
    log.length = 0;
    ctx.state = 'interrupted';
    await service.startLoop('chime', 70);
    expect(log).toEqual(['claim', 'resume', 'loop start']);
  });

  it('claims for a pending loop while locked and does not claim again on unlock', async () => {
    const { service, log } = logged();
    await service.startLoop('chime', 70);
    expect(log).toEqual(['claim']);
    await service.unlock();
    expect(log).toEqual(['claim', 'createContext', 'silent source', 'resume', 'loop start']);
    service.stop();
    expect(log.at(-1)).toBe('release');
  });

  it('claims synchronously for a preview, before unlock work, and releases when it ends', async () => {
    const { service, log, ctx } = logged();
    const done = service.preview('chime', 50);
    expect(log).toEqual(['claim', 'createContext', 'silent source', 'resume']);
    await done;
    expect(log.at(-1)).toBe('preview start');
    const source = ctx.sources.at(-1) as FakeSource;
    source.onended?.();
    expect(log.at(-1)).toBe('release');
  });

  it('claims then releases for an unknown preview sound', async () => {
    const { service, log } = logged();
    await service.preview('nope', 50);
    expect(log.filter((l) => l === 'claim' || l === 'release')).toEqual(['claim', 'release']);
    expect(log).not.toContain('preview start');
  });

  it('keeps the claim when preview A is replaced by B, and releases on B ending', async () => {
    const { service, log, ctx } = logged();
    await service.preview('chime', 50);
    const a = ctx.sources.at(-1) as FakeSource;
    await service.preview('glass', 50);
    const b = ctx.sources.at(-1) as FakeSource;
    log.length = 0;
    a.onended?.();
    expect(log).toEqual([]);
    b.onended?.();
    expect(log).toEqual(['release']);
  });

  it('does not touch the claim when a preview ends during the ring', async () => {
    const { service, log, ctx } = logged();
    await service.unlock();
    await service.startLoop('chime', 70);
    log.length = 0;
    await service.preview('glass', 50);
    expect(log).not.toContain('claim');
    (ctx.sources.at(-1) as FakeSource).onended?.();
    expect(log).not.toContain('release');
    service.stop();
    expect(log.filter((l) => l === 'release')).toHaveLength(1);
  });

  it('drops a preview superseded while loading without touching the claim', async () => {
    const { service, log } = logged();
    await service.unlock();
    const first = service.preview('glass', 50);
    const second = service.preview('chime', 50);
    await Promise.all([first, second]);
    expect(log.filter((l) => l === 'claim')).toHaveLength(1);
    expect(log).not.toContain('release');
  });

  it('releases when a preview finds audio still locked', async () => {
    const { service, log } = logged({ ctx: makeContext({ resumeFails: true }) });
    await service.preview('chime', 50);
    expect(log.filter((l) => l === 'claim' || l === 'release')).toEqual(['claim', 'release']);
  });

  it('ignores setArmed (positive control: while-armed acts on it)', () => {
    const idle = logged();
    idle.service.setArmed(true);
    idle.service.setArmed(false);
    expect(idle.log).toEqual([]);
    const armed = logged({ policy: 'while-armed' });
    armed.service.setArmed(true);
    expect(armed.log).toEqual(['claim']);
  });

  it('releases a held claim once when the context cannot be created, then logs nothing', async () => {
    const { service, log } = logged({ ctx: null });
    const done = service.preview('chime', 50);
    await done;
    expect(service.getStatus()).toBe('unsupported');
    expect(log).toEqual(['claim', 'createContext', 'release']);
    await service.startLoop('chime', 50);
    await service.preview('chime', 50);
    service.setArmed(true);
    await service.unlock();
    service.stop();
    expect(log).toEqual(['claim', 'createContext', 'release']);
  });

  it('works without a session port', async () => {
    const { service } = setup();
    await service.preview('chime', 50);
    await service.startLoop('chime', 50);
    service.stop();
    expect(service.getStatus()).toBe('ready');
  });
});

describe('audio session (while-armed)', () => {
  it('claims, plays silence and resumes on arming with a context, and only claims without one', async () => {
    const none = logged({ policy: 'while-armed' });
    none.service.setArmed(true);
    expect(none.log).toEqual(['claim']);
    const withCtx = logged({ policy: 'while-armed' });
    await withCtx.service.unlock();
    withCtx.log.length = 0;
    withCtx.service.setArmed(true);
    expect(withCtx.log).toEqual(['claim', 'silent source', 'resume']);
    withCtx.service.setArmed(true);
    expect(withCtx.log).toHaveLength(3);
  });

  it('keeps the claim through a ring and stop while armed, and releases on disarm', async () => {
    const { service, log } = logged({ policy: 'while-armed' });
    await service.unlock();
    service.setArmed(true);
    await service.startLoop('chime', 70);
    service.stop();
    expect(log).not.toContain('release');
    service.setArmed(false);
    expect(log.filter((l) => l === 'release')).toHaveLength(1);
  });

  it('keeps the claim when disarmed during the ring, and releases on stop', async () => {
    const { service, log } = logged({ policy: 'while-armed' });
    await service.unlock();
    service.setArmed(true);
    await service.startLoop('chime', 70);
    service.setArmed(false);
    expect(log).not.toContain('release');
    service.stop();
    expect(log.filter((l) => l === 'release')).toHaveLength(1);
  });

  it('never throws from setArmed when resume or the source fails, or the context is closed', async () => {
    const ctx = makeContext();
    const { service } = logged({ policy: 'while-armed', ctx });
    await service.unlock();
    ctx.resume.mockImplementation(() => {
      throw new Error('invalid state');
    });
    expect(() => service.setArmed(true)).not.toThrow();
    service.setArmed(false);
    ctx.resume.mockImplementation(() => Promise.reject(new Error('blocked')));
    expect(() => service.setArmed(true)).not.toThrow();
    await Promise.resolve();
    service.setArmed(false);
    ctx.state = 'closed';
    const before = ctx.sources.length;
    service.setArmed(true);
    expect(ctx.sources).toHaveLength(before);
  });
});

describe('audio session property test', () => {
  for (const policy of ['on-sound', 'while-armed'] as const) {
    it(`alternates claim and release, and sounds only while claimed (${policy})`, async () => {
      // Seeded generator: a failing sequence replays identically.
      let seed = 12345;
      const rand = (n: number): number => {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        return seed % n;
      };
      const { service, log, ctx } = logged({ policy });
      for (let i = 0; i < 200; i += 1) {
        switch (rand(6)) {
          case 0:
            await service.startLoop('chime', 50);
            break;
          case 1:
            service.stop();
            break;
          case 2:
            await service.preview(rand(2) === 0 ? 'chime' : 'nope', 50);
            break;
          case 3:
            ctx.sources.at(-1)?.onended?.();
            break;
          case 4:
            service.setArmed(rand(2) === 0);
            break;
          default:
            await service.unlock();
        }
      }
      let claimed = false;
      let sawSound = false;
      for (const entry of log) {
        if (entry === 'claim') {
          expect(claimed).toBe(false);
          claimed = true;
        } else if (entry === 'release') {
          expect(claimed).toBe(true);
          claimed = false;
        } else if (entry === 'loop start' || entry === 'preview start') {
          sawSound = true;
          expect(claimed).toBe(true);
        }
      }
      expect(sawSound).toBe(true);
    });
  }
});
