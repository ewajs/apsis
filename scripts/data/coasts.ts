/**
 * Where each spacecraft that flies on after its data is left (ADR 0022): its last sample,
 * and the body whose gravity rules there (`coastFrom`), from the data just written. The
 * app carries it on from there by two-body motion, to the end of the span.
 */
import { existsSync, readFileSync } from 'node:fs';
import {
  chunkPath,
  trackPath,
  yearOf,
  type Chunk,
  type DataIndex,
  type TrackChunk,
} from '../../src/core/ephemeris.ts';
import { positionAt, velocityAt, type BodyData } from '../../src/core/positions.ts';
import { coastFrom, GM, type Centre, type Coast } from '../../src/core/two-body.ts';
import { ARCHIVE_DIR } from './archive-files.ts';
import type { SpacecraftRecord } from './objects.ts';

/** The bodies a spacecraft may be left circling: every one with a GM but the Sun. */
const CENTRES = (Object.keys(GM) as Centre[]).filter((id) => id !== 'sun');

/**
 * The coasts of every spacecraft with `afterData: coasts` whose data ends inside the
 * index's span, by id.
 * @param live The live chunks just fetched, by their path under the data folder.
 */
export function coastsOf(
  spacecraft: readonly SpacecraftRecord[],
  index: DataIndex,
  live: ReadonlyMap<string, unknown>,
): Map<string, Coast> {
  /** A chunk by its path: fetched just now, or committed in the archive. */
  const read = <T>(path: string): T | undefined => {
    if (live.has(path)) return live.get(path) as T;
    const file = new URL(path.replace(/^archive\//, ''), ARCHIVE_DIR);
    return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : undefined;
  };
  /** A body's data for the years around `year`, as `positionAt` reads it. */
  const dataFor = (id: string, year: number): BodyData | undefined => {
    const entry = index.bodies.find((body) => body.id === id);
    if (!entry) return undefined;
    const states = new Map<number, Chunk>();
    const tracks = new Map<number, TrackChunk>();
    for (const wanted of [year - 1, year]) {
      const state = entry.years.find((y) => y.year === wanted);
      const chunk = state && read<Chunk>(chunkPath(id, state));
      if (chunk) states.set(wanted, chunk);
      const track = entry.track?.years.find((y) => y.year === wanted);
      const trackChunk = track && read<TrackChunk>(trackPath(id, track));
      if (trackChunk) tracks.set(wanted, trackChunk);
    }
    return { states, track: entry.track && { center: entry.track.center, chunks: tracks } };
  };
  const end = Date.parse(`${index.span.stop}T00:00Z`);
  const coasts = new Map<string, Coast>();
  for (const { id, mission } of spacecraft) {
    if (mission.afterData !== 'coasts' || !('horizons' in mission.positions)) continue;
    const entry = index.bodies.find((body) => body.id === id);
    // As fetched: Horizons' data may now end before the catalogue says.
    const coverage = entry?.coverage ?? mission.positions.coverage;
    if (Date.parse(`${coverage.to}T00:00Z`) >= end) continue;
    const lastYear = entry?.years.at(-1);
    const chunk = lastYear && read<Chunk>(chunkPath(id, lastYear));
    const last = chunk?.samples.at(-1);
    if (!last) throw new Error(`${id}: no last sample to coast on from`);
    const year = yearOf(last[0]);
    const world = new Map(
      CENTRES.flatMap((centre) => {
        const data = dataFor(centre, year);
        return data ? [[centre, data] as const] : [];
      }),
    );
    const candidates = CENTRES.flatMap((centre) => {
      const [at, velocity] = [
        positionAt(centre, last[0], world),
        velocityAt(centre, last[0], world),
      ];
      return at && velocity ? [{ id: centre, at, velocity }] : [];
    });
    coasts.set(id, coastFrom(last, candidates));
  }
  return coasts;
}
