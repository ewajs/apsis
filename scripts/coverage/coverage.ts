/**
 * Lists what everything Apsis shows still lacks (docs/guides/objects.md): a 3D model and its
 * part labels, a map or shape, pictures, Wikipedia in each language. Reads the objects and the generated
 * indexes; the milestone's to-do.
 *
 *   npm run coverage
 */
import { existsSync, readFileSync } from 'node:fs';
import { parseGalleryIndex } from '../../src/core/gallery.ts';
import { TEXTURES } from '../../src/core/looks.ts';
import { parseModelIndex } from '../../src/core/models.ts';
import { parseShapeIndex } from '../../src/core/shapes.ts';
import { readObjects } from '../data/objects.ts';
import { coverageReport, type CoverageEntry } from './report.ts';

const json = (file: string): unknown =>
  existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined;
const pictures = parseGalleryIndex(json('public/gallery/index.json')).objects;
const shapes = new Set(
  parseShapeIndex(json('public/models/bodies/index.json')).shapes.map((s) => s.id),
);
const models = new Map(
  parseModelIndex(json('public/models/index.json')).models.map((m) => [m.id, m]),
);

const entries: CoverageEntry[] = readObjects().map((object) => {
  const links = object.links.map((link) => link.url);
  return {
    id: object.id,
    kind: object.kind,
    map: object.id in TEXTURES,
    shape: shapes.has(object.id),
    model: models.has(object.id),
    partLabels: (models.get(object.id)?.labels?.length ?? 0) > 0,
    pictures: pictures[object.id]?.length ?? 0,
    wikipedia: {
      es: links.some((url) => url.startsWith('https://es.wikipedia.org/')),
      en: links.some((url) => url.startsWith('https://en.wikipedia.org/')),
    },
  };
});
console.log(coverageReport(entries));
