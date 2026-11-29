import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseGalleryIndex } from '../../src/core/gallery.ts';
import { readCatalogue } from '../data/catalogue.ts';
import { readObjects } from '../data/objects.ts';
import { imageName, readRecipes } from './recipes.ts';

const ids = [
  ...readCatalogue().map((mission) => mission.id),
  ...readObjects().map((object) => object.id),
];

describe('data/gallery.yaml', () => {
  it('passes validation', () => {
    expect(() => readRecipes(ids)).not.toThrow();
  });

  it('is what public/gallery/ holds: run `npm run gallery` after changing it', () => {
    const recipes = readRecipes(ids);
    const index = parseGalleryIndex(
      JSON.parse(readFileSync('public/gallery/index.json', 'utf8')),
    ).missions;
    expect(Object.keys(index)).toEqual([...recipes.keys()]);
    for (const [id, list] of recipes) {
      expect(
        index[id]!.map(({ credit, licence, source, caption }) => ({
          credit,
          licence,
          page: source,
          caption,
        })),
      ).toEqual(
        list.map(({ credit, licence, page, caption }) => ({ credit, licence, page, caption })),
      );
      index[id]!.forEach((image, i) => {
        expect(image.file).toBe(`${id}/${imageName(list[i]!)}.webp`);
        expect(existsSync(`public/gallery/${image.file}`)).toBe(true);
        expect(existsSync(`public/gallery/${image.thumb}`)).toBe(true);
      });
    }
  });
});

describe('readRecipes', () => {
  const write = (yaml: string) => {
    const file = join(mkdtempSync(join(tmpdir(), 'gallery-')), 'gallery.yaml');
    writeFileSync(file, yaml);
    return pathToFileURL(file);
  };
  const image = (url: string, licence = 'Public domain') => `
  - page: https://images.nasa.gov/details/x
    url: ${url}
    credit: NASA
    licence: ${licence}
    caption: { es: Hola, en: Hello }`;

  it('lists every problem: unknown missions, too few pictures, licences, repeats', () => {
    const file = write(
      `atlantis:${image('https://a/1')}${image('https://a/2')}${image('https://a/3')}
juno:${image('https://b/1')}${image('https://b/1', 'All rights reserved')}${image('http://b/3')}
dawn:${image('https://c/1')}
mro:${image('https://d/1')}
    trim: yes${image('https://d/2')}${image('https://d/3')}`,
    );
    expect(() => readRecipes(['juno', 'dawn', 'mro'], file)).toThrow(
      [
        'gallery.yaml:',
        '  atlantis: not in the catalogue',
        '  juno[1].licence is not one we accept',
        '  juno[1]: the same picture twice',
        '  juno[2].url must be an https URL',
        '  dawn: needs 3 to 4 images',
        '  mro[0].trim must be true or false',
      ].join('\n'),
    );
  });
});
