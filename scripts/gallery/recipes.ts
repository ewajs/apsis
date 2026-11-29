/**
 * What `data/gallery.yaml` holds (ADR 0017): for each mission or object, the pictures to show, each
 * with where it comes from, who to credit, its licence and a caption in both languages.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { isLicence, type Licence } from '../../src/core/gallery.ts';
import type { Localized } from '../../src/core/catalogue.ts';

/** One picture to fetch and convert. */
export type Recipe = {
  /** The page that shows it with its credit and licence. */
  page: string;
  /** A direct download of the original. */
  url: string;
  credit: string;
  licence: Licence;
  caption: Localized;
  /** Cut away a flat border around the picture (old scans framed in grey). */
  trim?: boolean;
};

/** Where the hand-written list lives. */
export const GALLERY_FILE = new URL('../../data/gallery.yaml', import.meta.url);

/** The fewest and most pictures a mission's gallery has. */
export const IMAGES_PER_MISSION = { min: 3, max: 4 } as const;

/**
 * Reads and checks `data/gallery.yaml` against the ids it may use (the catalogue's
 * missions and the objects); throws with every problem found.
 */
export function readRecipes(
  ids: readonly string[],
  file: URL = GALLERY_FILE,
): Map<string, Recipe[]> {
  const data: unknown = parse(readFileSync(file, 'utf8'));
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new Error('gallery.yaml: needs a map of mission id to images');
  }
  const problems: string[] = [];
  const recipes = new Map<string, Recipe[]>();
  const urls = new Set<string>();
  for (const [id, list] of Object.entries(data as Record<string, unknown>)) {
    if (!ids.includes(id)) problems.push(`${id}: not in the catalogue`);
    if (
      !Array.isArray(list) ||
      list.length < IMAGES_PER_MISSION.min ||
      list.length > IMAGES_PER_MISSION.max
    ) {
      problems.push(`${id}: needs ${IMAGES_PER_MISSION.min} to ${IMAGES_PER_MISSION.max} images`);
      continue;
    }
    list.forEach((entry: Record<string, unknown>, i) => {
      const where = `${id}[${i}]`;
      for (const key of ['page', 'url']) {
        const value = entry[key];
        if (typeof value !== 'string' || !value.startsWith('https://')) {
          problems.push(`${where}.${key} must be an https URL`);
        }
      }
      if (typeof entry.credit !== 'string' || entry.credit.trim() === '') {
        problems.push(`${where}.credit is missing`);
      }
      if (!isLicence(entry.licence)) problems.push(`${where}.licence is not one we accept`);
      const caption = entry.caption as Partial<Localized> | undefined;
      if (!caption?.es?.trim() || !caption.en?.trim()) {
        problems.push(`${where}.caption needs es and en`);
      }
      if (entry.trim !== undefined && typeof entry.trim !== 'boolean') {
        problems.push(`${where}.trim must be true or false`);
      }
      if (urls.has(entry.url as string)) problems.push(`${where}: the same picture twice`);
      urls.add(entry.url as string);
    });
    recipes.set(id, list as Recipe[]);
  }
  if (problems.length > 0) throw new Error(`gallery.yaml:\n  ${problems.join('\n  ')}`);
  return recipes;
}

/**
 * The name a picture's files take: from its source address (and whether it's trimmed),
 * so it stays put when the list is reordered, and a picture that changes gets a new
 * name (the service worker keeps each name for good).
 */
export function imageName(recipe: Recipe): string {
  const source = recipe.trim ? `${recipe.url}#trim` : recipe.url;
  return createHash('sha256').update(source).digest('hex').slice(0, 10);
}
