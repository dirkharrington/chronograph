import rawManifest from './manifest.json';

export interface SoundAsset {
  readonly id: string;
  readonly title: string;
  readonly loopGapMs: number;
  readonly source:
    | { readonly kind: 'file'; readonly url: string }
    | { readonly kind: 'synth'; readonly recipe: string };
}
export interface BackgroundAsset {
  readonly id: string;
  readonly title: string;
  readonly url: string; // hashed Vite URL
  readonly thumbUrl: string;
  readonly tone: 'light' | 'dark';
  readonly objectPosition: string; // default 'center'
}
export interface Credit {
  readonly title: string;
  readonly author: string;
  readonly sourceUrl: string | null;
  readonly licence: string;
}
export interface AssetManifest {
  readonly defaults: { readonly soundId: string; readonly backgroundId: string };
  readonly sounds: readonly SoundAsset[];
  readonly backgrounds: readonly BackgroundAsset[];
  readonly credits: readonly Credit[];
}

/** The parts of manifest.json this module reads (the full shape is contracts/assets.schema.json). */
interface RawCredit {
  readonly author: string;
  readonly sourceUrl?: string;
  readonly licence: string;
}
interface RawSoundBase extends RawCredit {
  readonly id: string;
  readonly title: string;
  readonly loopGapMs: number;
}
type RawSound =
  | (RawSoundBase & { readonly kind: 'file'; readonly file: string })
  | (RawSoundBase & { readonly kind: 'synth'; readonly recipe: string });
interface RawBackground extends RawCredit {
  readonly id: string;
  readonly title: string;
  readonly file: string;
  readonly thumbFile: string;
  readonly tone: 'light' | 'dark';
  readonly objectPosition?: string;
}
export interface RawManifest {
  readonly defaults: { readonly soundId: string; readonly backgroundId: string };
  readonly sounds: readonly RawSound[];
  readonly backgrounds: readonly RawBackground[];
  readonly fonts: readonly (RawCredit & { readonly family: string })[];
  readonly icons: readonly (RawCredit & { readonly title: string })[];
}

/** Hashed URLs keyed by path relative to src/assets, e.g. './sounds/glass.mp3'. */
export type UrlMap = Readonly<Record<string, string>>;

function urlFor(urls: UrlMap, repoPath: string): string {
  const url = urls[repoPath.replace(/^src\/assets\//, './')];
  if (url === undefined) {
    throw new Error(`Asset file is in the manifest but was not bundled: ${repoPath}`);
  }
  return url;
}

function credit(title: string, e: RawCredit): Credit {
  return { title, author: e.author, sourceUrl: e.sourceUrl ?? null, licence: e.licence };
}

export function buildManifest(
  raw: RawManifest,
  soundUrls: UrlMap,
  backgroundUrls: UrlMap,
): AssetManifest {
  return {
    defaults: raw.defaults,
    sounds: raw.sounds.map((s): SoundAsset => ({
      id: s.id,
      title: s.title,
      loopGapMs: s.loopGapMs,
      source:
        s.kind === 'file'
          ? { kind: 'file', url: urlFor(soundUrls, s.file) }
          : { kind: 'synth', recipe: s.recipe },
    })),
    backgrounds: raw.backgrounds.map((b) => ({
      id: b.id,
      title: b.title,
      url: urlFor(backgroundUrls, b.file),
      thumbUrl: urlFor(backgroundUrls, b.thumbFile),
      tone: b.tone,
      objectPosition: b.objectPosition ?? 'center',
    })),
    credits: [
      ...raw.sounds.map((s) => credit(s.title, s)),
      ...raw.backgrounds.map((b) => credit(b.title, b)),
      ...raw.fonts.map((f) => credit(f.family, f)),
      ...raw.icons.map((i) => credit(i.title, i)),
    ],
  };
}

const soundUrls = import.meta.glob<string>('./sounds/*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
});
const backgroundUrls = import.meta.glob<string>('./backgrounds/**/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});

/** Built from src/assets/manifest.json + import.meta.glob URL maps. */
export const manifest: AssetManifest = buildManifest(
  rawManifest as unknown as RawManifest,
  soundUrls,
  backgroundUrls,
);

export function findSound(m: AssetManifest, id: string): SoundAsset | undefined {
  return m.sounds.find((s) => s.id === id);
}

/** 'plain' has no entry, so it returns undefined. */
export function findBackground(m: AssetManifest, id: string): BackgroundAsset | undefined {
  return m.backgrounds.find((b) => b.id === id);
}
