import { readdirSync, readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { parseObjects, type ObjectRecord } from '../../src/core/objects.ts';

/** A spacecraft as written, with its mission and where its positions come from. */
export type SpacecraftRecord = Extract<ObjectRecord, { kind: 'spacecraft' }>;

/** Where the hand-written objects live: one YAML file per group (stars, planets…). */
export const OBJECTS_DIR = new URL('../../data/objects/', import.meta.url);

/**
 * Reads every `data/objects/*.yaml` (in name order), concatenated, and validates them
 * together, so a moon in one file can go around a planet in another (ADR 0020).
 */
export function readObjects(dir: URL = OBJECTS_DIR): ObjectRecord[] {
  const files = readdirSync(dir)
    .filter((file) => file.endsWith('.yaml'))
    .sort();
  const records = files.flatMap((file): unknown[] => {
    const data: unknown = parse(readFileSync(new URL(file, dir), 'utf8'));
    if (!Array.isArray(data)) throw new Error(`data/objects/${file} must be a list of objects`);
    return data;
  });
  return parseObjects(records);
}

/** The spacecraft among the objects, in the order written: what the data scripts fetch. */
export function readSpacecraft(dir: URL = OBJECTS_DIR): SpacecraftRecord[] {
  return readObjects(dir).filter(
    (object): object is SpacecraftRecord => object.kind === 'spacecraft',
  );
}
