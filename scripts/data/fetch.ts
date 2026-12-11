/**
 * Builds the data folder the app loads (ADR 0002, 0003, 0009, 0010, 0011):
 *
 * - `live/<body>/<year>.json`: fetched from JPL Horizons now, from the earlier of
 *   1 January and 60 days ago, to 10 years ahead (clipped to each spacecraft's coverage:
 *   beyond 60 days, its flight plan), skipping years already archived; a coverage that
 *   Horizons has since narrowed is followed, with a warning, and recorded in the index;
 * - `archive/<body>/<year>.json`: copied from the committed `data/archive/`;
 * - `index.json` (every body's years, and where each is, and the satellites' orbital
 *   data from CelesTrak, ADR 0016), `objects.json` (every `data/objects/*.yaml`,
 *   validated, ADR 0020) and `orbits.json` (from `data/orbits.json`, validated).
 *
 * The output is generated, never committed. Any failure exits non-zero, so a build
 * never ships partial data.
 *
 *   npm run data
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { assertOrbitFile } from '../../src/core/orbit-file.ts';
import {
  chunkByYear,
  chunkPath,
  DATA_FORMAT,
  trackByYear,
  trackPath,
  type DataIndex,
  type YearEntry,
} from '../../src/core/ephemeris.ts';
import { ARCHIVE_DIR, archivedYears } from './archive-files.ts';
import { allBodies, PLANETS, TRACK_ONLY } from './bodies.ts';
import { readObjects, readSpacecraft } from './objects.ts';
import { fetchSatellite } from './celestrak.ts';
import { coastsOf } from './coasts.ts';
import { fetchTrack, fetchWithEncounters } from './horizons-client.ts';

/**
 * Days of data behind today at least, and ahead of it before a spacecraft's positions
 * count as its flight plan (ADR 0022): how long the site stays right without a build.
 */
const LIVE_WINDOW_DAYS = 60;
/** Years ahead the timeline reaches: planets, moons and every mission's plan (ADR 0022). */
const FUTURE_YEARS = 10;
/** The step for every body; encounters get hourly samples around them. */
const STEP = '1d';

const output = new URL('../../public/data/', import.meta.url);
const DAY_MS = 86_400_000;
const isoDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);

const orbits: unknown = JSON.parse(
  readFileSync(new URL('../../data/orbits.json', import.meta.url), 'utf8'),
);
const { spacecraft, objects } = (() => {
  try {
    assertOrbitFile(
      orbits,
      PLANETS.map((planet) => planet.id),
    );
    return { spacecraft: readSpacecraft(), objects: readObjects() };
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
})();
const bodies = allBodies(spacecraft);

const now = Date.now();
const thisYear = new Date(now).getUTCFullYear();
// From 1 January, or 60 days back if that's earlier (in January, before last year is
// archived, the last two months are still there).
const start = isoDate(Math.min(Date.UTC(thisYear, 0, 1), now - LIVE_WINDOW_DAYS * DAY_MS));
const today = new Date(now);
const stop = isoDate(Date.UTC(thisYear + FUTURE_YEARS, today.getUTCMonth(), today.getUTCDate()));
const planFrom = isoDate(now + LIVE_WINDOW_DAYS * DAY_MS);
console.log(`Fetching ${bodies.length} bodies from Horizons, ${start} to ${stop}, step ${STEP}`);

const index: DataIndex = {
  format: DATA_FORMAT,
  fetchedAt: new Date(now).toISOString(),
  span: { start, stop },
  planFrom,
  bodies: [],
};
const files: [string, unknown][] = [];
try {
  // One request at a time, to be polite to Horizons (ADR 0002).
  for (const body of bodies) {
    const archived = archivedYears(body.id);
    // The live window, from the first year that isn't archived: archived years are never
    // fetched again.
    const liveFrom = (done: number[]) => {
      let from = start;
      while (done.includes(Number(from.slice(0, 4))))
        from = `${Number(from.slice(0, 4)) + 1}-01-01`;
      return from;
    };
    // Moons and small bodies have no heliocentric states, only their track.
    const samples = TRACK_ONLY.includes(body.kind)
      ? []
      : await fetchWithEncounters(body, liveFrom(archived), stop, STEP);
    const live = chunkByYear(samples, body).filter((chunk) => !archived.includes(chunk.year));
    console.log(
      `  ${body.id.padEnd(20)} archive ${archived.length} year(s), live ${live.length} chunk(s), ${samples.length} samples`,
    );
    const years: YearEntry[] = [
      ...archived.map((year) => ({ year, archived: true })),
      ...live.map((chunk) => ({ year: chunk.year, archived: false })),
    ];
    for (const chunk of live)
      files.push([chunkPath(body.id, { year: chunk.year, archived: false }), chunk]);
    let track: { center: string; years: YearEntry[] } | undefined;
    if (body.track) {
      const archivedTrack = archivedYears(body.id, 'track');
      const elements = await fetchTrack(body, liveFrom(archivedTrack), stop);
      const liveTrack = trackByYear(elements, body.id, body.track.center).filter(
        (chunk) => !archivedTrack.includes(chunk.year),
      );
      for (const chunk of liveTrack) {
        files.push([trackPath(body.id, { year: chunk.year, archived: false }), chunk]);
      }
      track = {
        center: body.track.center,
        years: [
          ...archivedTrack.map((year) => ({ year, archived: true })),
          ...liveTrack.map((chunk) => ({ year: chunk.year, archived: false })),
        ],
      };
      console.log(
        `  ${''.padEnd(20)} track around ${body.track.center}: archive ${archivedTrack.length}, ${elements.length} live samples`,
      );
    }
    if (years.length === 0 && !track?.years.length) continue;
    const { id, horizonsId, kind, coverage } = body;
    // The coverage as fetched: narrower than the catalogue's if Horizons' is now.
    index.bodies.push({
      id,
      horizonsId,
      kind,
      years,
      ...(track && { track }),
      ...(coverage && { coverage }),
    });
  }
  // Satellites around Earth: one CelesTrak request each, also one at a time.
  for (const { id, mission } of spacecraft) {
    if (!('celestrak' in mission.positions)) continue;
    const satellite = await fetchSatellite(mission.positions.celestrak, id);
    console.log(`  ${id.padEnd(20)} CelesTrak elements of ${satellite.EPOCH}`);
    index.bodies.push({ id, kind: 'spacecraft', years: [], satellite });
  }
  // The spacecraft that fly on after their data: where each was left (ADR 0022).
  const coasts = coastsOf(spacecraft, index, new Map(files));
  for (const body of index.bodies) {
    const coast = coasts.get(body.id);
    if (!coast) continue;
    body.coast = coast;
    console.log(`  ${body.id.padEnd(20)} coasts on around ${coast.center} after its data`);
  }
} catch (error) {
  console.error(`\nData fetch failed: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
}

// Everything fetched and valid: only now replace what was there.
rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });
if (existsSync(ARCHIVE_DIR)) cpSync(ARCHIVE_DIR, new URL('archive/', output), { recursive: true });
for (const [file, content] of [
  ...files,
  ['index.json', index] as const,
  ['objects.json', objects] as const,
  ['orbits.json', orbits] as const,
]) {
  const url = new URL(file, output);
  mkdirSync(new URL('./', url), { recursive: true });
  writeFileSync(url, JSON.stringify(content));
}
const archivedCount = index.bodies.reduce(
  (n, b) => n + b.years.filter((y) => y.archived).length,
  0,
);
console.log(
  `Wrote ${files.length} live chunks, ${archivedCount} archived, index.json, objects.json and orbits.json to public/data/`,
);
