import { describe, expect, it, vi } from 'vitest';
import { renderSynth, tone, type OfflineAudioContextLike } from './synth';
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
