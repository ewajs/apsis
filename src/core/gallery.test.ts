import { describe, expect, it } from 'vitest';
import { isLicence, parseGalleryIndex } from './gallery.ts';

const launch = {
  file: 'juno/1a2b3c4d.webp',
  thumb: 'juno/1a2b3c4d-thumb.webp',
  width: 1600,
  height: 1067,
  credit: 'NASA/Bill Ingalls',
  licence: 'Public domain',
  source: 'https://images.nasa.gov/details/201108050004HQ',
  caption: { es: 'Despega Juno.', en: 'Juno lifts off.' },
};

/** The problems `parseGalleryIndex` reports for `data`, one per line. */
function problems(data: unknown): string[] {
  try {
    parseGalleryIndex(data);
  } catch (error) {
    return (error as Error).message
      .split('\n')
      .slice(1)
      .map((line) => line.trim());
  }
  return [];
}

describe('parseGalleryIndex', () => {
  it('accepts a valid index', () => {
    const index = { version: 1, missions: { juno: [launch] } };
    expect(parseGalleryIndex(index)).toEqual(index);
  });

  it('refuses another version or shape', () => {
    expect(() => parseGalleryIndex({ version: 2, missions: {} })).toThrow(/version: 1/);
    expect(() => parseGalleryIndex({ version: 1, missions: [] })).toThrow(/version: 1/);
  });

  it('lists every problem, with its place', () => {
    expect(
      problems({
        version: 1,
        missions: {
          juno: [
            { ...launch, credit: ' ', width: 0 },
            3,
            { ...launch, height: 10.5, licence: 'All rights reserved', caption: { es: 'Sí' } },
          ],
          dawn: [],
        },
      }),
    ).toEqual([
      'juno[0].credit is missing',
      'juno[0].width must be a positive whole number of pixels',
      'juno[1] is not an object',
      'juno[2].height must be a positive whole number of pixels',
      'juno[2].licence must be one of: Public domain, CC BY-SA 3.0 IGO, CC BY 4.0',
      'juno[2].caption needs es and en',
      'dawn: needs a list of images',
    ]);
  });
});

describe('isLicence', () => {
  it('knows the licences an image may come under, and only those', () => {
    expect(isLicence('CC BY-SA 3.0 IGO')).toBe(true);
    expect(isLicence('CC BY-NC 3.0 IGO')).toBe(false);
    expect(isLicence('toString')).toBe(false);
  });
});
