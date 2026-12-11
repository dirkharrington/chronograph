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
  // Four quick triangle notes climbing a C major chord; brighter and more insistent than chime.
  arpeggio: {
    durationMs: 900,
    render(ctx) {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((frequencyHz, i) => {
        tone(ctx, { type: 'triangle', frequencyHz, startS: i * 0.12, durationS: 0.4, peak: 0.35 });
      });
    },
  },
  // Dry tick-tock knock: a short sine body plus a quieter, higher click, no sustain.
  'wood-block': {
    durationMs: 600,
    render(ctx) {
      const knocks = [
        { startS: 0, body: 1250, click: 3400, bodyS: 0.05 },
        { startS: 0.45, body: 830, click: 2250, bodyS: 0.06 },
      ];
      for (const { startS, body, click, bodyS } of knocks) {
        tone(ctx, { type: 'sine', frequencyHz: body, startS, durationS: bodyS, peak: 0.5 });
        tone(ctx, { type: 'sine', frequencyHz: click, startS, durationS: 0.02, peak: 0.12 });
      }
    },
  },
  // Gentle three-note roll: each bar is a sine fundamental plus its 4x overtone.
  marimba: {
    durationMs: 1100,
    render(ctx) {
      const notes = [392, 493.88, 587.33];
      notes.forEach((frequencyHz, i) => {
        const startS = i * 0.18;
        tone(ctx, { type: 'sine', frequencyHz, startS, durationS: 0.7, peak: 0.45 });
        tone(ctx, {
          type: 'sine',
          frequencyHz: frequencyHz * 4,
          startS,
          durationS: 0.15,
          peak: 0.08,
        });
      });
    },
  },
};
