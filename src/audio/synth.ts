/**
 * Synth sounds are written as small recipes (oscillators and gain envelopes) and rendered once
 * into an AudioBuffer through an offline context, so a synth sound plays the same way as a file.
 */

/** The subset of OfflineAudioContext a recipe and the renderer use, so tests can pass fakes. */
export interface OfflineAudioContextLike {
  readonly sampleRate: number;
  readonly destination: AudioNode;
  createOscillator(): OscillatorNode;
  createGain(): GainNode;
  startRendering(): Promise<AudioBuffer>;
}

export interface SynthRecipe {
  readonly durationMs: number;
  /** Renders into an OfflineAudioContext-like target. */
  render(ctx: OfflineAudioContextLike): void;
}

export type CreateOfflineContext = (
  lengthFrames: number,
  sampleRate: number,
) => OfflineAudioContextLike;

/** Renders one recipe to a buffer of `durationMs` at `sampleRate`. */
export function renderSynth(
  recipe: SynthRecipe,
  createOfflineContext: CreateOfflineContext,
  sampleRate: number,
): Promise<AudioBuffer> {
  // At least one frame, because an offline context cannot be created with a length of 0.
  const frames = Math.max(1, Math.ceil((recipe.durationMs / 1000) * sampleRate));
  const ctx = createOfflineContext(frames, sampleRate);
  recipe.render(ctx);
  return ctx.startRendering();
}

export interface ToneSpec {
  readonly type: OscillatorType;
  readonly frequencyHz: number;
  /** Seconds from the start of the buffer. */
  readonly startS: number;
  readonly durationS: number;
  /** Peak gain, 0..1. */
  readonly peak: number;
}

const ATTACK_S = 0.01;
const FLOOR = 0.0001; // exponential ramps cannot reach 0

/** One oscillator through a gain envelope (fast attack, exponential decay) into the destination. */
export function tone(ctx: OfflineAudioContextLike, spec: ToneSpec): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = spec.type;
  osc.frequency.value = spec.frequencyHz;
  const end = spec.startS + spec.durationS;
  gain.gain.setValueAtTime(FLOOR, spec.startS);
  gain.gain.linearRampToValueAtTime(spec.peak, spec.startS + ATTACK_S);
  gain.gain.exponentialRampToValueAtTime(FLOOR, end);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(spec.startS);
  osc.stop(end);
}
