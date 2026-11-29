/**
 * The photo galleries of missions and objects (`public/gallery/index.json`, written by `npm run
 * gallery` from `data/gallery.yaml`; ADR 0017) and their validation. Pure.
 */
import type { Localized } from './catalogue.ts';

/**
 * The licences an image may come under, each with the page that states it (`null` when
 * there is none to link: NASA's images carry no copyright). An image under any other
 * licence is refused, so a mistake in the data can't ship a picture we may not show.
 */
export const LICENCES = {
  'Public domain': null,
  'CC BY-SA 3.0 IGO': 'https://creativecommons.org/licenses/by-sa/3.0/igo/',
  'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/',
} as const satisfies Record<string, string | null>;

/** A licence an image may come under (see `LICENCES`). */
export type Licence = keyof typeof LICENCES;

/** One picture in a mission's gallery. */
export type GalleryImage = {
  /** The large WebP (at most 1600 px), relative to the gallery folder. */
  file: string;
  /** Its thumbnail, relative to the gallery folder. */
  thumb: string;
  /** The large file's size in pixels: the viewer keeps its room before it arrives. */
  width: number;
  height: number;
  /** Who made it, as its source asks to be credited: "NASA/JPL-Caltech". */
  credit: string;
  licence: Licence;
  /** The page it was taken from, which states its credit and licence. */
  source: string;
  /** What it shows, in both languages; also its alternative text. */
  caption: Localized;
};

/**
 * The gallery index: each mission's or object's pictures, by id, in the order shown. (The
 * key kept its first name when objects joined: missions become objects in step 9.5.)
 */
export type GalleryIndex = { version: 1; missions: Record<string, GalleryImage[]> };

/** Whether `licence` is one an image may come under. */
export function isLicence(licence: unknown): licence is Licence {
  return typeof licence === 'string' && Object.hasOwn(LICENCES, licence);
}

/** Checks a parsed `index.json` and returns it typed; throws with every problem found. */
export function parseGalleryIndex(data: unknown): GalleryIndex {
  const record = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);
  const text = (value: unknown) => typeof value === 'string' && value.trim() !== '';
  if (!record(data) || data.version !== 1 || !record(data.missions)) {
    throw new Error('gallery index: needs { version: 1, missions: { <id>: [...] } }');
  }
  const problems: string[] = [];
  for (const [id, images] of Object.entries(data.missions)) {
    if (!Array.isArray(images) || images.length === 0) {
      problems.push(`${id}: needs a list of images`);
      continue;
    }
    images.forEach((image: unknown, i) => {
      const where = `${id}[${i}]`;
      if (!record(image)) return problems.push(`${where} is not an object`);
      for (const key of ['file', 'thumb', 'credit', 'source']) {
        if (!text(image[key])) problems.push(`${where}.${key} is missing`);
      }
      for (const key of ['width', 'height']) {
        const size = image[key];
        if (typeof size !== 'number' || !Number.isInteger(size) || size <= 0) {
          problems.push(`${where}.${key} must be a positive whole number of pixels`);
        }
      }
      if (!isLicence(image.licence)) {
        problems.push(`${where}.licence must be one of: ${Object.keys(LICENCES).join(', ')}`);
      }
      const caption = image.caption;
      if (!record(caption) || !text(caption.es) || !text(caption.en)) {
        problems.push(`${where}.caption needs es and en`);
      }
      return undefined;
    });
  }
  if (problems.length > 0) throw new Error(`gallery index:\n  ${problems.join('\n  ')}`);
  return data as GalleryIndex;
}
