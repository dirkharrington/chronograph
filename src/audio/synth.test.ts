import { describe, expect, it, vi } from 'vitest';
import { renderSynth, tone, type OfflineAudioContextLike, type SynthRecipe } from './synth';
import { synthRecipes } from './synthRecipes';

function makeOffline() {
  const calls: string[] = [];
  const oscillators: { type: string; frequency: { value: number }; start: number; stop: number }[] =
    [];
  const params: { values: [string, number, number][] }[] = [];
  const startRendering = vi.fn(() => Promise.resolve({ length: 1 } as AudioBuffer));
  const ctx: OfflineAudioContextLike = {
    sampleRate: 8000,
    destination: { name: 'destination' } as unknown as AudioNode,
    createOscillator() {
      const record = { type: '', frequency: { value: 0 }, start: 0, stop: 0 };
      oscillators.push(record);
      return {
        set type(value: string) {
          record.type = value;
        },
        frequency: record.frequency,
        start: (t: number) => {
          record.start = t;
        },
        stop: (t: number) => {
          record.stop = t;
        },
        connect: vi.fn(() => calls.push('osc.connect')),
      } as unknown as OscillatorNode;
    },
    createGain() {
      const p = { values: [] as [string, number, number][] };
      params.push(p);
      const param = (name: string) => (value: number, time: number) =>
        p.values.push([name, value, time]);
      return {
        gain: {
          setValueAtTime: param('set'),
          linearRampToValueAtTime: param('linear'),
          exponentialRampToValueAtTime: param('exp'),
        },
        connect: vi.fn((dest: unknown) =>
          calls.push(dest === ctx.destination ? 'gain.destination' : 'gain.other'),
        ),
      } as unknown as GainNode;
    },
    startRendering,
  };
  return { ctx, calls, oscillators, params, startRendering };
}

describe('tone', () => {
  it('builds an oscillator through a gain envelope into the destination', () => {
    const { ctx, calls, oscillators, params } = makeOffline();
    tone(ctx, { type: 'square', frequencyHz: 440, startS: 0.5, durationS: 0.25, peak: 0.3 });
    expect(oscillators[0]).toEqual({
      type: 'square',
      frequency: { value: 440 },
      start: 0.5,
      stop: 0.75,
    });
    expect(params[0]?.values).toEqual([
      ['set', 0.0001, 0.5],
      ['linear', 0.3, 0.51],
      ['exp', 0.0001, 0.75],
    ]);
    expect(calls).toEqual(['osc.connect', 'gain.destination']);
  });
});

describe('renderSynth', () => {
  it('sizes the offline context from the recipe duration and renders', async () => {
    const { ctx, startRendering } = makeOffline();
    const create = vi.fn(() => ctx);
    const render = vi.fn();
    await renderSynth({ durationMs: 250, render }, create, 8000);
    expect(create).toHaveBeenCalledWith(2000, 8000);
    expect(render).toHaveBeenCalledWith(ctx);
    expect(startRendering).toHaveBeenCalled();
  });

  it('never asks for an empty buffer', async () => {
    const { ctx } = makeOffline();
    const create = vi.fn(() => ctx);
    await renderSynth({ durationMs: 0, render: vi.fn() }, create, 8000);
    expect(create).toHaveBeenCalledWith(1, 8000);
  });
});

describe('synthRecipes', () => {
  it('has exactly the seven recipes of the design', () => {
    expect(Object.keys(synthRecipes).sort()).toEqual([
      'arpeggio',
      'beeper',
      'chime',
      'marimba',
      'pulse',
      'soft-bell',
      'wood-block',
    ]);
  });

  it('plays the notes the design specifies for the three added recipes', () => {
    const notes = (id: string) => {
      const { ctx, oscillators } = makeOffline();
      synthRecipes[id]?.render(ctx);
      return oscillators.map((o) => [o.type, o.frequency.value, o.start]);
    };
    expect(notes('arpeggio')).toEqual([
      ['triangle', 523.25, 0],
      ['triangle', 659.25, 0.12],
      ['triangle', 783.99, 0.24],
      ['triangle', 1046.5, 0.36],
    ]);
    expect(notes('wood-block')).toEqual([
      ['sine', 1250, 0],
      ['sine', 3400, 0],
      ['sine', 830, 0.45],
      ['sine', 2250, 0.45],
    ]);
    expect(notes('marimba').map((n) => n[1])).toEqual([
      392, 1568, 493.88, 1975.52, 587.33, 2349.32,
    ]);
  });

  it.each(Object.entries(synthRecipes))(
    '%s renders notes that end inside its duration',
    (_name, recipe) => {
      const { ctx, oscillators } = makeOffline();
      recipe.render(ctx);
      expect(oscillators.length).toBeGreaterThan(0);
      for (const osc of oscillators) {
        expect(osc.stop).toBeLessThanOrEqual(recipe.durationMs / 1000);
        expect(osc.stop).toBeGreaterThan(osc.start);
      }
    },
  );
});

type AutomationEvent = readonly [kind: string, value: number, time: number];

/** Value of one gain's recorded automation at time t (0 outside its first..last event). */
function envelopeAt(events: readonly AutomationEvent[], t: number): number {
  const first = events[0];
  const last = events[events.length - 1];
  if (!first || !last || t < first[2] || t > last[2]) return 0;
  let prev = first;
  for (const event of events.slice(1)) {
    if (t <= event[2]) {
      const [, v0, t0] = prev;
      const [kind, v1, t1] = event;
      const f = (t - t0) / (t1 - t0);
      return kind === 'exp' ? v0 * (v1 / v0) ** f : v0 + (v1 - v0) * f;
    }
    prev = event;
  }
  return last[1];
}

/** Reports every way a recipe breaks the 3.6 Bounds; empty when it keeps them. */
function boundViolations(recipe: SynthRecipe): string[] {
  const { ctx, oscillators, params } = makeOffline();
  recipe.render(ctx);
  const found = new Set<string>();
  for (const osc of oscillators) {
    const hz = osc.frequency.value;
    if (!Number.isFinite(hz) || hz <= 0 || hz > 20000) found.add('frequency');
  }
  for (const { values } of params) {
    for (const [kind, value] of values) {
      if (kind !== 'set' && (!Number.isFinite(value) || value <= 0 || value > 1)) {
        found.add('peak');
      }
    }
  }
  for (let ms = 0; ms <= recipe.durationMs; ms += 1) {
    const sum = params.reduce((acc, p) => acc + envelopeAt(p.values, ms / 1000), 0);
    if (sum > 1) {
      found.add('sum');
      break;
    }
  }
  return [...found];
}

describe('synth bounds (3.6)', () => {
  it.each(Object.entries(synthRecipes))(
    '%s keeps frequency, peak and summed-envelope bounds',
    (_name, recipe) => {
      expect(boundViolations(recipe)).toEqual([]);
    },
  );

  const single = (frequencyHz: number, peak: number): SynthRecipe => ({
    durationMs: 500,
    render: (ctx) => tone(ctx, { type: 'sine', frequencyHz, startS: 0, durationS: 0.4, peak }),
  });

  it('accepts a tone exactly at 20 000 Hz and peak 1', () => {
    expect(boundViolations(single(20000, 1))).toEqual([]);
  });

  it('reports a frequency above 20 kHz', () => {
    expect(boundViolations(single(20001, 0.5))).toEqual(['frequency']);
  });

  it('reports a non-positive or non-finite frequency', () => {
    expect(boundViolations(single(0, 0.5))).toEqual(['frequency']);
    expect(boundViolations(single(Number.NaN, 0.5))).toEqual(['frequency']);
  });

  it('reports a peak above 1', () => {
    expect(boundViolations(single(440, 1.01))).toContain('peak');
  });

  it('reports two overlapping tones at peak 0.6 each', () => {
    const recipe: SynthRecipe = {
      durationMs: 500,
      render: (ctx) => {
        tone(ctx, { type: 'sine', frequencyHz: 440, startS: 0, durationS: 0.4, peak: 0.6 });
        tone(ctx, { type: 'sine', frequencyHz: 660, startS: 0, durationS: 0.4, peak: 0.6 });
      },
    };
    expect(boundViolations(recipe)).toEqual(['sum']);
  });

  it('evaluates linear and exponential ramps and holds outside the automation', () => {
    const events: AutomationEvent[] = [
      ['set', 0.0001, 1],
      ['linear', 0.5, 2],
      ['exp', 0.0001, 3],
    ];
    expect(envelopeAt(events, 0.5)).toBe(0);
    expect(envelopeAt(events, 1.5)).toBeCloseTo(0.25005);
    expect(envelopeAt(events, 2.5)).toBeCloseTo(0.5 * (0.0001 / 0.5) ** 0.5);
    expect(envelopeAt(events, 3.5)).toBe(0);
    expect(envelopeAt([], 1)).toBe(0);
    expect(envelopeAt([['set', 0.3, 1]], 1)).toBe(0.3);
  });
});
