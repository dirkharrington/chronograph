import { buildManifest, findBackground, findSound, manifest, type RawManifest } from './assets';

const author = { author: 'A', licence: 'CC0-1.0' };
const raw: RawManifest = {
  defaults: { soundId: 'chime', backgroundId: 'plain' },
  sounds: [
    { id: 'chime', title: 'Chime', kind: 'synth', recipe: 'chime', loopGapMs: 800, ...author },
    {
      id: 'glass',
      title: 'Glass',
      kind: 'file',
      file: 'src/assets/sounds/glass.mp3',
      loopGapMs: 700,
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:glass.ogg',
      ...author,
    },
  ],
  backgrounds: [
    {
      id: 'moss',
      title: 'Moss',
      file: 'src/assets/backgrounds/moss.webp',
      thumbFile: 'src/assets/backgrounds/thumbs/moss.webp',
      tone: 'dark',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Moss.webp',
      ...author,
    },
    {
      id: 'dunes',
      title: 'Dunes',
      file: 'src/assets/backgrounds/dunes.webp',
      thumbFile: 'src/assets/backgrounds/thumbs/dunes.webp',
      tone: 'light',
      objectPosition: '30% 70%',
      ...author,
    },
  ],
  fonts: [{ family: 'Figtree', sourceUrl: 'https://github.com/erikdkennedy/figtree', ...author }],
  icons: [{ title: 'App icon', ...author }],
};
const soundUrls = { './sounds/glass.mp3': '/assets/glass-abc.mp3' };
const backgroundUrls = {
  './backgrounds/moss.webp': '/assets/moss-abc.webp',
  './backgrounds/thumbs/moss.webp': '/assets/moss-thumb-abc.webp',
  './backgrounds/dunes.webp': '/assets/dunes-abc.webp',
  './backgrounds/thumbs/dunes.webp': '/assets/dunes-thumb-abc.webp',
};

describe('buildManifest', () => {
  const m = buildManifest(raw, soundUrls, backgroundUrls);

  it('maps file sounds to hashed URLs and keeps synth recipes', () => {
    expect(m.sounds).toEqual([
      { id: 'chime', title: 'Chime', loopGapMs: 800, source: { kind: 'synth', recipe: 'chime' } },
      {
        id: 'glass',
        title: 'Glass',
        loopGapMs: 700,
        source: { kind: 'file', url: '/assets/glass-abc.mp3' },
      },
    ]);
  });

  it('maps backgrounds, defaulting objectPosition to center', () => {
    expect(m.backgrounds[0]).toEqual({
      id: 'moss',
      title: 'Moss',
      url: '/assets/moss-abc.webp',
      thumbUrl: '/assets/moss-thumb-abc.webp',
      tone: 'dark',
      objectPosition: 'center',
    });
    expect(m.backgrounds[1]?.objectPosition).toBe('30% 70%');
  });

  it('builds credits for every entry, with null for original work', () => {
    expect(m.credits.map((c) => c.title)).toEqual([
      'Chime',
      'Glass',
      'Moss',
      'Dunes',
      'Figtree',
      'App icon',
    ]);
    expect(m.credits[0]?.sourceUrl).toBeNull();
    expect(m.credits[1]?.sourceUrl).toBe('https://commons.wikimedia.org/wiki/File:glass.ogg');
  });

  it('keeps the defaults', () => {
    expect(m.defaults).toEqual({ soundId: 'chime', backgroundId: 'plain' });
  });

  it('throws a clear error when a manifest file was not bundled', () => {
    expect(() => buildManifest(raw, {}, backgroundUrls)).toThrow(/src\/assets\/sounds\/glass\.mp3/);
  });
});

describe('find helpers', () => {
  const m = buildManifest(raw, soundUrls, backgroundUrls);

  it('finds sounds by id', () => {
    expect(findSound(m, 'glass')?.title).toBe('Glass');
    expect(findSound(m, 'nope')).toBeUndefined();
  });

  it('finds backgrounds by id; plain has no entry', () => {
    expect(findBackground(m, 'dunes')?.title).toBe('Dunes');
    expect(findBackground(m, 'plain')).toBeUndefined();
  });
});

describe('shipped manifest', () => {
  it('has a synth default sound', () => {
    const sound = findSound(manifest, manifest.defaults.soundId);
    expect(sound?.source.kind).toBe('synth');
  });
});
