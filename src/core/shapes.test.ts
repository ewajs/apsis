import { describe, expect, it } from 'vitest';
import { parseShapeIndex } from './shapes.ts';

const phobos = {
  id: 'phobos',
  file: 'phobos.glb',
  credit: 'R. W. Gaskell, NASA Planetary Data System',
  licence: 'Public domain',
  source: 'https://sbn.psi.edu/pds/resource/phobosshape.html',
};

describe('parseShapeIndex', () => {
  it('accepts a valid index', () => {
    const index = { version: 1, shapes: [phobos] };
    expect(parseShapeIndex(index)).toEqual(index);
  });

  it('lists every problem, and refuses another shape of file', () => {
    expect(() => parseShapeIndex({ version: 1, shapes: [{ ...phobos, credit: '' }, 3] })).toThrow(
      /shapes\[0\]\.credit is missing\n {2}shapes\[1\] is not an object/,
    );
    expect(() => parseShapeIndex([phobos])).toThrow(/version: 1/);
  });
});
