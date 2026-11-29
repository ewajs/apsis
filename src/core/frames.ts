/**
 * Reference frames (ADR 0004). Data uses the ecliptic J2000 frame, z towards ecliptic
 * north. Here: the turn from the equatorial (ICRF) frame that star and pole directions
 * are given in, the galactic frame, the frame a body and its parent turn in (ADR 0019),
 * and three.js's y-up axes. The only place that knows.
 */
import { cross, dot, length, normalize, radians, scale, subtract, type Vector3 } from './math.ts';

/** The obliquity of the ecliptic at J2000: the angle between the two frames. */
export const OBLIQUITY_DEG = 23.4392911;

/** A direction given as right ascension and declination (equatorial, ICRF), as a unit vector. */
export function equatorialDirection(raDeg: number, decDeg: number): Vector3 {
  const [ra, dec] = [radians(raDeg), radians(decDeg)];
  return [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];
}

/**
 * An equatorial (ICRF) vector in the ecliptic frame: a turn about x (the vernal
 * equinox, which both frames share) by the obliquity.
 */
export function equatorialToEcliptic([x, y, z]: Vector3): Vector3 {
  const e = radians(OBLIQUITY_DEG);
  return [x, Math.cos(e) * y + Math.sin(e) * z, -Math.sin(e) * y + Math.cos(e) * z];
}

/**
 * The Milky Way's axes, in the ecliptic frame: towards the galactic centre (in
 * Sagittarius), the north galactic pole, and galactic longitude 90°. From the IAU
 * definition of galactic coordinates in ICRF.
 */
export function galacticAxes(): { centre: Vector3; north: Vector3; east: Vector3 } {
  const centre = equatorialDirection(266.40499, -28.93617);
  const north = equatorialDirection(192.85948, 27.12825);
  return {
    centre: equatorialToEcliptic(centre),
    north: equatorialToEcliptic(north),
    east: equatorialToEcliptic(cross(north, centre)),
  };
}

/**
 * An ecliptic vector in scene axes: `(x, y, z)` becomes `(x, z, −y)`. A rotation of
 * −90° about x, not a mirror, so orbits keep turning the same way.
 * @example toScene([1, 2, 3]) // [1, 3, -2]
 */
export function toScene([x, y, z]: Vector3): Vector3 {
  return [x, z, -y];
}

/**
 * How far the camera may stand from the focus, in pair separations, and still turn with
 * that pair (ADR 0019). Farther, the pair is a speck in the middle of the view (a twentieth
 * of the distance across is about a sixteenth of the view's height): the camera turns with
 * the next pair up instead, so the solar system doesn't wheel round with Io.
 */
export const PAIR_SPAN = 20;

/**
 * Which pair a camera `distanceKm` from the focus turns with, as an index into
 * `separationsKm`: the distances from the focus to its parent, from that parent to its
 * own, and so on up to the Sun. The first one at least `1 / PAIR_SPAN` of the camera's
 * distance; `-1` when none is (the camera turns with the stars).
 * @example pairInView([421_800, 778_000_000], 30_000) // 0: Io and Jupiter
 * @example pairInView([421_800, 778_000_000], 1.5e9) // 1: Jupiter and the Sun
 */
export function pairInView(separationsKm: readonly number[], distanceKm: number): number {
  return separationsKm.findIndex((separation) => distanceKm <= PAIR_SPAN * separation);
}

/** Three unit axes at right angles, right-handed (x × y = z), in the ecliptic frame. */
export type Axes = { x: Vector3; y: Vector3; z: Vector3 };

/** Ecliptic north, the fallback "up" when an orbit gives none. */
const NORTH: Vector3 = [0, 0, 1];
/**
 * Below this, as a fraction of `|r| |v|`, the motion is too nearly along the line to
 * the parent to say which plane the orbit is in.
 */
const DEGENERATE = 1e-9;

/**
 * The frame a body and the parent it circles turn in (ADR 0019): x from the parent to
 * the body, z square to the orbit's plane (`r × v`), y completing them (z × x). Seen in
 * it, the parent stays where it is and the orbit's plane stays level, however fast the
 * pair goes round. z is turned to the side of the plane nearer ecliptic north, so a
 * retrograde moon isn't seen upside down. With no plane to go by (moving straight
 * towards or away from the parent), z is ecliptic north made square to x.
 * @param position The body's position relative to its parent, km.
 * @param velocity Its velocity relative to its parent (any unit: only its direction counts).
 * @returns The axes, or `null` when the body sits on its parent.
 */
export function pairFrame(position: Vector3, velocity: Vector3): Axes | null {
  if (length(position) === 0) return null;
  const x = normalize(position);
  const normal = cross(position, velocity);
  let z =
    length(normal) > DEGENERATE * length(position) * length(velocity)
      ? normalize(normal)
      : squareTo(x, NORTH);
  if (dot(z, NORTH) < 0) z = scale(z, -1);
  return { x, y: cross(z, x), z };
}

/**
 * `v` made square to the unit vector `x` (its part along `x` taken away), as a unit
 * vector; ecliptic x made square to it instead when `v` lies along `x`.
 */
function squareTo(x: Vector3, v: Vector3): Vector3 {
  const square = subtract(v, scale(x, dot(v, x)));
  if (length(square) > DEGENERATE) return normalize(square);
  return squareTo(x, [1, 0, 0]);
}
