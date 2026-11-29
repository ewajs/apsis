import { describe, expect, it } from 'vitest';
import { coverageReport, gaps, type CoverageEntry } from './report.ts';

const entry = (over: Partial<CoverageEntry>): CoverageEntry => ({
  id: 'jupiter',
  kind: 'planet',
  map: true,
  shape: false,
  model: false,
  partLabels: false,
  pictures: 3,
  wikipedia: { es: true, en: true },
  ...over,
});

describe('gaps', () => {
  it('finds nothing missing in a complete planet', () => {
    expect(gaps(entry({}))).toEqual([]);
  });

  it('asks each kind for its own look', () => {
    expect(gaps(entry({ map: false }))).toEqual(['map']);
    expect(gaps(entry({ kind: 'spacecraft', map: false }))).toEqual(['3D model']);
    // With a model, its parts named in close-up.
    expect(gaps(entry({ kind: 'spacecraft', model: true }))).toEqual(['part labels']);
    expect(gaps(entry({ kind: 'spacecraft', model: true, partLabels: true }))).toEqual([]);
    // An irregular moon's real shape stands in for a map; a plain colour doesn't.
    expect(gaps(entry({ kind: 'moon', map: false, shape: true }))).toEqual([]);
    expect(gaps(entry({ kind: 'small', map: false }))).toEqual(['map or shape']);
  });

  it('lists missing pictures and links', () => {
    expect(gaps(entry({ pictures: 0, wikipedia: { es: false, en: true } }))).toEqual([
      'pictures',
      'Wikipedia es',
    ]);
  });
});

describe('coverageReport', () => {
  it('lines up what each lacks, then counts', () => {
    expect(coverageReport([entry({}), entry({ id: 'io', kind: 'moon', pictures: 0 })])).toBe(
      [
        'id       kind        missing',
        'jupiter  planet      ✓',
        'io       moon        pictures',
        '',
        '1 of 2 complete. Missing:',
        '  pictures        1',
      ].join('\n'),
    );
  });
});
