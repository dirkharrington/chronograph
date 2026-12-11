import { tone, type SynthRecipe } from './synth';

/**
 * The code-written sounds. Keys match `recipe` in src/assets/manifest.json (a test checks that
 * every synth manifest entry has one). Original work, CC0-1.0.
 */
export const synthRecipes: Readonly<Record<string, SynthRecipe>> = {
  // Two soft sine notes, a rising fifth.
  chime: {
    durationMs: 1200,
    render(ctx) {
      tone(ctx, { type: 'sine', frequencyHz: 880, startS: 0, durationS: 0.7, peak: 0.5 });
      tone(ctx, { type: 'sine', frequencyHz: 1318.5, startS: 0.18, durationS: 1.0, peak: 0.4 });
    },
  },
  // A bell-like note: fundamental plus an inharmonic partial, long decay.
  'soft-bell': {
    durationMs: 1600,
    render(ctx) {
      tone(ctx, { type: 'sine', frequencyHz: 523.25, startS: 0, durationS: 1.5, peak: 0.5 });
      tone(ctx, { type: 'sine', frequencyHz: 1407, startS: 0, durationS: 0.8, peak: 0.2 });
    },
  },
  // Three short square-wave beeps, like a kitchen timer.
  beeper: {
    durationMs: 800,
    render(ctx) {
      for (const startS of [0, 0.25, 0.5]) {
        tone(ctx, { type: 'square', frequencyHz: 1000, startS, durationS: 0.15, peak: 0.2 });
      }
    },
  },
  // Two soft triangle pulses.
  pulse: {
    durationMs: 700,
    render(ctx) {
      for (const startS of [0, 0.3]) {
        tone(ctx, { type: 'triangle', frequencyHz: 660, startS, durationS: 0.25, peak: 0.5 });
      }
    },
  },
};
