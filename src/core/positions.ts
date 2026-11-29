/**
 * Where any body is, from whatever data it has (ADR 0015): its track of orbital
 * elements around a parent when there's one for that instant, added to the parent's
 * position; otherwise its heliocentric states; past the end of a spacecraft's data, its
 * two-body coast (ADR 0022). Pure: data in, km out.
 */
import { position, yearOf, type Chunk, type TrackChunk } from './ephemeris.ts';
import { positionFromSamples, type ElementSample } from './elements.ts';
import { stateFromChunks } from './interpolate.ts';
import { gpEpochMs, satellitePosition, type GpElements } from './earth-orbit.ts';
import { add, scale, subtract, type Vector3 } from './math.ts';
import { utcMsFromTdbSeconds } from './time.ts';
import { coastOffset, type Coast } from './two-body.ts';

/** A body's loaded data: heliocentric states by year, and its track, if it has one. */
export type BodyData = {
  states: ReadonlyMap<number, Chunk>;
  track?: { center: string; chunks: ReadonlyMap<number, TrackChunk> } | undefined;
  /** A satellite around Earth: its CelesTrak elements (ADR 0016). */
  satellite?: GpElements | undefined;
  /** A spacecraft that flies on after its data: where it was left (ADR 0022). */
  coast?: Coast | undefined;
};

/** How far from its data's epoch a satellite is shown: its error grows by the day. */
export const SATELLITE_DAYS = 3;

/** Every body's loaded data, by id. The Sun needs none: it's the origin. */
export type World = ReadonlyMap<string, BodyData>;

/** Half the span used to estimate a velocity from positions, in seconds. */
const VELOCITY_SPAN_S = 60;

/**
 * The track sample in force at `t`: the latest at or before it (its ellipse is the one
 * to draw), or `null` outside the loaded years.
 */
export function trackSampleAt(
  chunks: ReadonlyMap<number, TrackChunk>,
  t: number,
): ElementSample | null {
  const year = yearOf(t);
  for (const candidate of [year, year - 1]) {
    const samples = chunks.get(candidate)?.samples;
    if (!samples?.length || t < samples[0]![0] || t > samples.at(-1)![0]) continue;
    let found = samples[0]!;
    for (const sample of samples) if (sample[0] <= t) found = sample;
    return found;
  }
  return null;
}

/** A track's offset from its parent at `t` (km), or `null` outside its loaded years. */
export function trackOffset(chunks: ReadonlyMap<number, TrackChunk>, t: number): Vector3 | null {
  const year = yearOf(t);
  // A year's chunk ends with the next year's first sample; just after New Year the
  // instant may still be in last year's.
  for (const candidate of [year, year - 1]) {
    const chunk = chunks.get(candidate);
    const at = chunk ? positionFromSamples(chunk.samples, t) : null;
    if (at) return at;
  }
  return null;
}

/**
 * Where body `id` is at `t` (TDB seconds since J2000), heliocentric ecliptic km; `null`
 * when nothing loaded covers that instant. Parents are looked up the same way.
 */
export function positionAt(id: string, t: number, world: World): Vector3 | null {
  if (id === 'sun') return [0, 0, 0];
  const body = world.get(id);
  if (!body) return null;
  if (body.satellite) {
    const ms = utcMsFromTdbSeconds(t);
    if (Math.abs(ms - gpEpochMs(body.satellite)) > SATELLITE_DAYS * 86_400_000) return null;
    const earth = positionAt('earth', t, world);
    return earth ? add(earth, satellitePosition(body.satellite, ms)) : null;
  }
  if (body.track) {
    const offset = trackOffset(body.track.chunks, t);
    const parent = offset ? positionAt(body.track.center, t, world) : null;
    if (offset && parent) return add(parent, offset);
  }
  const state = stateFromChunks(body.states, t);
  if (state) return position(state);
  return body.coast ? coastingAt(body.coast, t, world) : null;
}

/**
 * Where a coasting spacecraft is at `t`: its centre's position plus how far its two-body
 * orbit has taken it (ADR 0022); `null` before its data ends, or without its centre.
 */
function coastingAt(coast: Coast, t: number, world: World): Vector3 | null {
  const offset = coastOffset(coast, t);
  const centre = offset ? positionAt(coast.center, t, world) : null;
  return offset && centre ? add(centre, offset) : null;
}

/**
 * Whether body `id`'s position at `t` is its two-body coast (ADR 0022), not data: past
 * the end of its data, with nothing loaded covering the instant.
 */
export function coastingAtTime(id: string, t: number, world: World): boolean {
  const body = world.get(id);
  return (
    body?.coast !== undefined && t > body.coast.epoch && stateFromChunks(body.states, t) === null
  );
}

/**
 * How fast and which way body `id` moves at `t`, relative to the Sun (km/s): from its
 * states, or across two positions a minute either side for a track.
 */
export function velocityAt(id: string, t: number, world: World): Vector3 | null {
  if (id === 'sun') return [0, 0, 0];
  const body = world.get(id);
  if (!body) return null;
  const state = body.track ? null : stateFromChunks(body.states, t);
  if (state) return [state[4], state[5], state[6]];
  const [before, after] = [
    positionAt(id, t - VELOCITY_SPAN_S, world),
    positionAt(id, t + VELOCITY_SPAN_S, world),
  ];
  return before && after ? scale(subtract(after, before), 1 / (2 * VELOCITY_SPAN_S)) : null;
}
