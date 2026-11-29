import { describe, expect, it } from 'vitest';
import { linkCatalogue } from '../../src/core/objects.ts';
import { PLANETS } from './bodies.ts';
import { readObjects } from './objects.ts';

describe('data/objects/', () => {
  it('passes validation and links', () => {
    expect(() => linkCatalogue(readObjects(), {})).not.toThrow();
  });

  it('has the Sun and every planet the data script fetches', () => {
    const ids = readObjects().map((object) => object.id);
    expect(ids).toContain('sun');
    for (const planet of PLANETS) expect(ids).toContain(planet.id);
  });

  it('links each planet to Wikipedia in both languages', () => {
    for (const object of readObjects()) {
      const wikipedia = object.links.filter((link) => link.url.includes('wikipedia.org'));
      expect(wikipedia.map((link) => link.lang).sort(), object.id).toEqual(['en', 'es']);
    }
  });
});
