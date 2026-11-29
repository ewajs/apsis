/**
 * Builds the missions' photo galleries (docs/guides/gallery.md): `npm run gallery`.
 *
 * Reads `data/gallery.yaml`; downloads each original once (into `.cache/gallery/`), and
 * writes a WebP at most `LARGE_PX` on its longer side and a `THUMB_PX` square thumbnail (its middle)
 * into `public/gallery/<id>/`, then `public/gallery/index.json` (what the app reads) and
 * `public/gallery/CREDITS.md`.
 *
 *   npm run gallery                 every mission
 *   npm run gallery -- --id juno    one
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { format, resolveConfig } from 'prettier';
import sharp from 'sharp';
import { parseGalleryIndex, type GalleryImage } from '../../src/core/gallery.ts';
import { readCatalogue } from '../data/catalogue.ts';
import { readObjects } from '../data/objects.ts';
import { imageName, readRecipes, type Recipe } from './recipes.ts';

/** The large picture's longer side, at most: sharp on a desktop, light on a phone. */
const LARGE_PX = 1600;
/** The thumbnail's side: about 80 px in the card, at a phone's three pixels per point. */
const THUMB_PX = 320;
/** WebP quality: photos of spacecraft and planets show no artefacts above about 75. */
const QUALITY = { large: 80, thumb: 72 };

const OUT = 'public/gallery';
const CACHE = '.cache/gallery';
const INDEX = `${OUT}/index.json`;

const { values } = parseArgs({ options: { id: { type: 'string' } } });
const recipes = readRecipes([
  ...readCatalogue().map((mission) => mission.id),
  ...readObjects().map((object) => object.id),
]);
mkdirSync(CACHE, { recursive: true });

const previous = existsSync(INDEX)
  ? parseGalleryIndex(JSON.parse(readFileSync(INDEX, 'utf8'))).missions
  : {};
const missions: Record<string, GalleryImage[]> = {};
for (const [id, list] of recipes) {
  const kept = previous[id];
  if (values.id && id !== values.id && kept) {
    missions[id] = kept;
    continue;
  }
  mkdirSync(`${OUT}/${id}`, { recursive: true });
  const images: GalleryImage[] = [];
  for (const recipe of list) images.push(await build(id, recipe));
  // Pictures no longer in the list go.
  const names = new Set(images.flatMap((image) => [image.file, image.thumb]));
  for (const file of readdirSync(`${OUT}/${id}`)) {
    if (!names.has(`${id}/${file}`)) rmSync(`${OUT}/${id}/${file}`);
  }
  missions[id] = images;
  console.log(`  ${id.padEnd(20)} ${images.length} images`);
}

const index = parseGalleryIndex({ version: 1, missions });
writeFileSync(
  INDEX,
  await format(JSON.stringify(index, null, 2), { ...(await resolveConfig(INDEX)), parser: 'json' }),
);
const CREDITS = `${OUT}/CREDITS.md`;
writeFileSync(
  CREDITS,
  await format(credits(index.missions, recipes), {
    ...(await resolveConfig(CREDITS)),
    parser: 'markdown',
  }),
);
const count = Object.values(missions).flat().length;
console.log(`Wrote ${count} images for ${Object.keys(missions).length} galleries to ${OUT}/`);

/** Downloads one picture (once) and writes its large WebP and thumbnail. */
async function build(id: string, recipe: Recipe): Promise<GalleryImage> {
  const name = imageName(recipe);
  const downloaded = await download(name, recipe.url);
  // A scan's flat frame goes: trim() cuts the border that matches the corner pixel.
  const original = recipe.trim ? await sharp(downloaded).trim().toBuffer() : downloaded;
  const file = `${id}/${name}.webp`;
  const thumb = `${id}/${name}-thumb.webp`;
  // `rotate()` with no angle applies a camera's orientation tag, so portraits stand up.
  const large = await sharp(original)
    .rotate()
    .resize(LARGE_PX, LARGE_PX, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: QUALITY.large, effort: 5 })
    .toFile(`${OUT}/${file}`);
  await sharp(original)
    .rotate()
    .resize(THUMB_PX, THUMB_PX, { fit: 'cover' })
    .webp({ quality: QUALITY.thumb, effort: 5 })
    .toFile(`${OUT}/${thumb}`);
  return {
    file,
    thumb,
    width: large.width,
    height: large.height,
    credit: recipe.credit,
    licence: recipe.licence,
    source: recipe.page,
    caption: recipe.caption,
  };
}

/** The original's bytes, downloaded once into the cache (never committed). */
async function download(name: string, url: string): Promise<Buffer> {
  const cached = `${CACHE}/${name}`;
  if (!existsSync(cached)) {
    const response = await fetch(url, { headers: { 'user-agent': 'apsis-gallery' } });
    if (!response.ok) throw new Error(`${response.status} for ${url}`);
    writeFileSync(cached, Buffer.from(await response.arrayBuffer()));
  }
  return readFileSync(cached);
}

/** The credits file beside the pictures: each one's source, credit and licence. */
function credits(index: Record<string, GalleryImage[]>, recipes: Map<string, Recipe[]>): string {
  const lines = [
    '# Gallery credits',
    '',
    'Written by `npm run gallery` from `data/gallery.yaml`; do not edit by hand. Each picture',
    "is its source's original, resized and converted to WebP (an adaptation; those under",
    'CC BY-SA 3.0 IGO are shared here under the same licence). NASA images carry no',
    'copyright; NASA is credited as the source.',
    '',
  ];
  for (const [id, images] of Object.entries(index)) {
    lines.push(`## ${id}`, '', '| File | Credit | Licence | Source |', '| --- | --- | --- | --- |');
    images.forEach((image, i) => {
      const original = recipes.get(id)?.[i]?.url ?? '';
      lines.push(
        `| \`${image.file}\` | ${image.credit} | ${image.licence} | [page](${image.source}), [original](${original}) |`,
      );
    });
    lines.push('');
  }
  return lines.join('\n');
}
