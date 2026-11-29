/**
 * What `npm run coverage` reports (docs/guides/objects.md): for everything Apsis shows,
 * what it still lacks. Pure: `coverage.ts` reads the files and hands the facts in.
 */
import type { ObjectKind } from '../../src/core/objects.ts';

/** What's known about one thing Apsis shows. */
export type CoverageEntry = {
  id: string;
  kind: ObjectKind;
  map: boolean;
  shape: boolean;
  model: boolean;
  /** Whether its model names its parts in close-up (step 11.2). */
  partLabels: boolean;
  pictures: number;
  /** Whether it links to Wikipedia in each language. */
  wikipedia: { es: boolean; en: boolean };
};

/**
 * What an entry lacks: how it looks (a spacecraft's model, then its part labels; a
 * planet's or the Sun's map; a moon's or small body's map or real shape, a plain colour not
 * counting), pictures, Wikipedia in each language.
 */
export function gaps(entry: CoverageEntry): string[] {
  const missing: string[] = [];
  if (entry.kind === 'spacecraft') {
    if (!entry.model) missing.push('3D model');
    else if (!entry.partLabels) missing.push('part labels');
  } else if (entry.kind === 'star' || entry.kind === 'planet') {
    if (!entry.map) missing.push('map');
  } else if (!entry.map && !entry.shape) {
    missing.push('map or shape');
  }
  if (entry.pictures === 0) missing.push('pictures');
  if (!entry.wikipedia.es) missing.push('Wikipedia es');
  if (!entry.wikipedia.en) missing.push('Wikipedia en');
  return missing;
}

/** The report: one line per entry with what it lacks, then how many lack each thing. */
export function coverageReport(entries: readonly CoverageEntry[]): string {
  const width = Math.max(...entries.map((entry) => entry.id.length)) + 2;
  const counts = new Map<string, number>();
  const lines = entries.map((entry) => {
    const missing = gaps(entry);
    for (const gap of missing) counts.set(gap, (counts.get(gap) ?? 0) + 1);
    return `${entry.id.padEnd(width)}${entry.kind.padEnd(12)}${missing.join(', ') || '✓'}`;
  });
  const complete = entries.filter((entry) => gaps(entry).length === 0).length;
  return [
    `${'id'.padEnd(width)}${'kind'.padEnd(12)}missing`,
    ...lines,
    '',
    `${complete} of ${entries.length} complete. Missing:`,
    ...[...counts].map(([gap, count]) => `  ${gap.padEnd(16)}${count}`),
  ].join('\n');
}
