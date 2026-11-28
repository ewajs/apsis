/**
 * The irregular bodies' real shapes the app can show (`public/models/bodies/index.json`,
 * written by `npm run shapes`) and their validation. Pure. Each shape is in the frame and
 * size of the scene's unit sphere (docs/guides/close-ups.md), so it replaces the sphere
 * as it is.
 */

/** One body's shape. */
export type ShapeEntry = {
  /** The body's id (`phobos`, `comet-67p`). */
  id: string;
  /** The GLB file, relative to the bodies folder. */
  file: string;
  /** Who made it, as they ask to be credited. */
  credit: string;
  /** The licence, by name. */
  licence: string;
  /** Where it came from. */
  source: string;
};

/** The shapes index. */
export type ShapeIndex = { version: 1; shapes: ShapeEntry[] };

/** Checks a parsed `index.json` and returns it typed; throws with every problem found. */
export function parseShapeIndex(data: unknown): ShapeIndex {
  const record = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);
  if (!record(data) || data.version !== 1 || !Array.isArray(data.shapes)) {
    throw new Error('shapes index: needs { version: 1, shapes: [...] }');
  }
  const problems: string[] = [];
  data.shapes.forEach((entry: unknown, i) => {
    if (!record(entry)) return problems.push(`shapes[${i}] is not an object`);
    for (const key of ['id', 'file', 'credit', 'licence', 'source']) {
      if (typeof entry[key] !== 'string' || entry[key] === '') {
        problems.push(`shapes[${i}].${key} is missing`);
      }
    }
    return undefined;
  });
  if (problems.length > 0) throw new Error(`shapes index:\n  ${problems.join('\n  ')}`);
  return data as ShapeIndex;
}
