import { findSound, type AssetManifest, type SoundAsset } from '../assets/assets';
import { renderSynth, type CreateOfflineContext, type SynthRecipe } from './synth';

export type { OfflineAudioContextLike, SynthRecipe } from './synth';

/** The subset of Web Audio the service uses, so tests can pass fakes. */
export interface AudioContextLike {
  readonly state: 'suspended' | 'running' | 'closed' | 'interrupted';
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly destination: AudioNode;
  resume(): Promise<void>;
  createGain(): GainNode;
  createBufferSource(): AudioBufferSourceNode;
  createBuffer(channels: number, length: number, sampleRate: number): AudioBuffer;
  decodeAudioData(data: ArrayBuffer): Promise<AudioBuffer>;
}

export type AudioStatus = 'locked' | 'ready' | 'unsupported';

export interface AudioService {
  getStatus(): AudioStatus;
  subscribe(listener: () => void): () => void;
  /** Call from a user gesture. Creates/resumes the context, plays a silent buffer, starts any pending loop. */
  unlock(): Promise<void>;
  /** Plays once (no gap/loop), cancelling any earlier preview. Never interrupts a ringing loop. No fallback. */
  preview(soundId: string, volume: number): Promise<void>;
  /**
   * Loops sound + loopGapMs until stop(). If locked, remembered and started on unlock(). If the sound is unknown or its
   * file fails to fetch or decode, loops manifest.defaults.soundId instead (same volume, its own loopGapMs). Never rejects.
   */
  startLoop(soundId: string, volume: number): Promise<void>;
  setVolume(volume: number): void; // 0..100, applies to the playing loop/preview
  stop(): void; // stops loop, preview and any pending loop
  /**
   * Whether a timer is set (running, paused or ringing). Only the 'while-armed' policy acts on it. Never throws,
   * never starts an audible sound.
   */
  setArmed(armed: boolean): void;
}

/** The page's audio session: claim() makes it exclusive 'playback' (the iOS silent switch does not mute it), release() undoes it. */
export interface AudioSessionPort {
  claim(): void;
  release(): void;
}

/** 'on-sound' claims only while a sound is wanted; 'while-armed' also while a timer is set (ADR 0010). */
export type AudioSessionPolicy = 'on-sound' | 'while-armed';

export interface AudioServiceDeps {
  createContext: () => AudioContextLike | null; // null -> 'unsupported'
  createOfflineContext: CreateOfflineContext;
  session?: AudioSessionPort;
  sessionPolicy?: AudioSessionPolicy; // default 'on-sound'
  fetchSound: (url: string) => Promise<ArrayBuffer>; // same-origin, served from SW precache
  manifest: AssetManifest;
  recipes: Readonly<Record<string, SynthRecipe>>;
}

interface Playing {
  readonly source: AudioBufferSourceNode;
  readonly gain: GainNode;
}

/** Perceptual volume curve: 0..100 (clamped, non-finite as 0) becomes a gain of v^2. */
export function volumeToGain(volume: number): number {
  const v = Number.isFinite(volume) ? Math.min(100, Math.max(0, volume)) / 100 : 0;
  return v * v;
}

export function createAudioService(deps: AudioServiceDeps): AudioService {
  const { manifest, recipes } = deps;
  const listeners = new Set<() => void>();
  const buffers = new Map<string, Promise<AudioBuffer | null>>();
  const loopBuffers = new Map<string, AudioBuffer>();

  let status: AudioStatus = 'locked';
  let ctx: AudioContextLike | null = null;
  let pending: { readonly soundId: string; readonly volume: number } | null = null;
  let loop: Playing | null = null;
  let previewing: Playing | null = null;
  // Session bookkeeping: claim() and release() strictly alternate, starting with claim().
  const { session } = deps;
  const policy: AudioSessionPolicy = deps.sessionPolicy ?? 'on-sound';
  let loopWanted = false;
  let previewWanted = false;
  let armed = false;
  let held = false;
  // Bumped by every start and stop, so a request that finished decoding after a newer one is dropped.
  let loopToken = 0;
  let previewToken = 0;

  // `status` changes inside unlock(); reading it through a function stops TypeScript narrowing it.
  function readStatus(): AudioStatus {
    return status;
  }

  function setStatus(next: AudioStatus): void {
    if (next === status) return;
    status = next;
    if (next === 'unsupported' && held) {
      held = false;
      session?.release();
    }
    listeners.forEach((l) => l());
  }

  /** Claims when a sound is wanted and the claim is not held, releases when none is. Silent once unsupported. */
  function syncSession(): void {
    if (session === undefined || status === 'unsupported') return;
    // claim() and release() must strictly alternate, so only act when the wanted state differs from the held one.
    const wanted = loopWanted || previewWanted || (policy === 'while-armed' && armed);
    if (wanted === held) return;
    held = wanted;
    if (wanted) session.claim();
    else session.release();
  }

  /** A silent one-frame source, which finishes an unlock on browsers that need a started source. */
  function playSilence(context: AudioContextLike): void {
    play(context, context.createBuffer(1, 1, context.sampleRate), 0, false);
  }

  function load(soundId: string, context: AudioContextLike): Promise<AudioBuffer | null> {
    const sound = findSound(manifest, soundId);
    if (sound === undefined) return Promise.resolve(null);
    const source = sound.source;
    let work: Promise<AudioBuffer>;
    if (source.kind === 'file') {
      work = deps.fetchSound(source.url).then((data) => context.decodeAudioData(data));
    } else if (Object.hasOwn(recipes, source.recipe)) {
      const recipe = recipes[source.recipe] as SynthRecipe;
      // createOfflineContext or recipe.render can throw synchronously; that must become a failed load.
      work = new Promise<AudioBuffer>((resolve) => {
        resolve(renderSynth(recipe, deps.createOfflineContext, context.sampleRate));
      });
    } else {
      return Promise.resolve(null);
    }
    return work.catch(() => null);
  }

  /** Decoded or rendered buffer, cached per id. A failure is not cached, so a retry can succeed. */
  function getBuffer(soundId: string, context: AudioContextLike): Promise<AudioBuffer | null> {
    let cached = buffers.get(soundId);
    if (cached === undefined) {
      cached = load(soundId, context).then((buffer) => {
        if (buffer === null) buffers.delete(soundId);
        return buffer;
      });
      buffers.set(soundId, cached);
    }
    return cached;
  }

  /** The sound followed by loopGapMs of silence. */
  function getLoopBuffer(
    soundId: string,
    gapMs: number,
    buffer: AudioBuffer,
    context: AudioContextLike,
  ): AudioBuffer {
    let looped = loopBuffers.get(soundId);
    if (looped === undefined) {
      const gapFrames = Math.round((gapMs / 1000) * buffer.sampleRate);
      looped = context.createBuffer(
        buffer.numberOfChannels,
        buffer.length + gapFrames,
        buffer.sampleRate,
      );
      for (let c = 0; c < buffer.numberOfChannels; c += 1) {
        looped.getChannelData(c).set(buffer.getChannelData(c));
      }
      loopBuffers.set(soundId, looped);
    }
    return looped;
  }

  function play(
    context: AudioContextLike,
    buffer: AudioBuffer,
    gainValue: number,
    looping: boolean,
  ): Playing {
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.loop = looping;
    gain.gain.value = gainValue;
    source.connect(gain);
    gain.connect(context.destination);
    source.start();
    return { source, gain };
  }

  function halt(playing: Playing | null): void {
    if (playing === null) return;
    playing.source.stop();
    playing.source.disconnect();
    playing.gain.disconnect();
  }

  async function runLoop(soundId: string, vol: number, context: AudioContextLike): Promise<void> {
    loopToken += 1;
    const token = loopToken;
    halt(loop);
    loop = null;
    // The alarm must not be silent because one sound is bad: fall back to the default (a synth sound).
    let playId = soundId;
    let buffer = await getBuffer(soundId, context);
    if (token !== loopToken) return;
    if (buffer === null && soundId !== manifest.defaults.soundId) {
      playId = manifest.defaults.soundId;
      buffer = await getBuffer(playId, context);
      if (token !== loopToken) return;
    }
    if (buffer === null) return;
    // A buffer exists only for a sound the manifest lists.
    const { loopGapMs } = findSound(manifest, playId) as SoundAsset;
    const looped = getLoopBuffer(playId, loopGapMs, buffer, context);
    loop = play(context, looped, volumeToGain(vol), true);
  }

  /**
   * The work up to the first await runs synchronously inside the gesture: the silent source is started and
   * resume() is called before anything is awaited, because iOS Safari can drop the user activation across an await.
   * Also recovers a context that iOS left suspended or interrupted (call, Siri, lock) or closed.
   */
  async function unlock(): Promise<void> {
    if (status === 'unsupported') return;
    if (ctx === null || ctx.state === 'closed') ctx = deps.createContext();
    if (ctx === null) {
      setStatus('unsupported');
      return;
    }
    const context = ctx;
    // iOS can suspend or interrupt a ready context, so 'ready' alone is not enough to skip the unlock work.
    if (status === 'ready' && context.state === 'running') return;
    playSilence(context);
    let resumed: Promise<void>;
    try {
      resumed = context.resume();
    } catch {
      return; // still locked; the next gesture tries again
    }
    try {
      await resumed;
    } catch {
      return;
    }
    if (context.state !== 'running') return;
    setStatus('ready');
    const request = pending;
    pending = null;
    if (request !== null) await runLoop(request.soundId, request.volume, context);
  }

  return {
    getStatus: () => status,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    unlock,
    async preview(soundId, vol) {
      // unlock() starts its silent source and resume() synchronously, still inside the click that asked for the preview.
      // The claim comes first, so the context is created and resumed under 'playback'.
      previewWanted = true;
      syncSession();
      await unlock();
      if (readStatus() !== 'ready' || ctx === null) {
        previewWanted = false;
        syncSession();
        return;
      }
      const context = ctx;
      previewToken += 1;
      const token = previewToken;
      halt(previewing);
      previewing = null;
      const buffer = await getBuffer(soundId, context);
      if (token !== previewToken) return; // a newer preview or stop() owns the claim now
      if (buffer === null) {
        previewWanted = false;
        syncSession();
        return;
      }
      const playing = play(context, buffer, volumeToGain(vol), false);
      previewing = playing;
      playing.source.onended = () => {
        if (previewing !== playing) return;
        previewing = null;
        previewWanted = false;
        syncSession();
      };
    },
    async startLoop(soundId, vol) {
      if (status === 'unsupported') return;
      loopWanted = true;
      syncSession();
      if (ctx === null || status === 'locked') {
        pending = { soundId, volume: vol };
        return;
      }
      // After a call or lock iOS leaves the context interrupted: ask again, so the loop sounds once it can.
      if (ctx.state !== 'running') ctx.resume().catch(() => undefined);
      await runLoop(soundId, vol, ctx);
    },
    setVolume(vol) {
      const gain = volumeToGain(vol);
      for (const playing of [loop, previewing]) {
        if (playing !== null) playing.gain.gain.value = gain;
      }
    },
    setArmed(next) {
      if (next === armed) return;
      armed = next;
      if (policy !== 'while-armed') return;
      syncSession();
      if (!next || status === 'unsupported' || ctx === null || ctx.state === 'closed') return;
      // Inside the Start gesture: activate the context under 'playback', as unlock() does.
      try {
        playSilence(ctx);
        ctx.resume().catch(() => undefined);
      } catch {
        // still locked; the next gesture tries again
      }
    },
    stop() {
      loopWanted = false;
      previewWanted = false;
      loopToken += 1;
      previewToken += 1;
      pending = null;
      halt(loop);
      halt(previewing);
      loop = null;
      previewing = null;
      syncSession();
    },
  };
}
