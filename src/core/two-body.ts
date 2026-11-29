/**
 * Two-body motion: a body moving under one other's gravity alone, as Kepler described.
 * How long an orbit takes, which body's gravity rules where (its sphere of influence),
 * and where a body on a known state will be any time later, on an ellipse or a hyperbola
 * alike. Apsis carries a spacecraft on from its last known state this way once its data
 * ends (ADR 0022). Pure. See docs/guides/orbits.md.
 */
import { add, cross, dot, length, scale, subtract, type Vector3 } from './math.ts';
import type { Sample } from './ephemeris.ts';

/**
 * Gravitational parameters (GM), km³/s², of the bodies a spacecraft may be left circling
 * (JPL's DE440 and its small-body values): the Sun, the planets (without their moons),
 * Ceres and Vesta.
 */
export const GM = {
  sun: 132_712_440_041.279,
  mercury: 22_031.868,
  venus: 324_858.592,
  earth: 398_600.435,
  mars: 42_828.375,
  jupiter: 126_686_531.9,
  saturn: 37_931_206.234,
  uranus: 5_793_951.256,
  neptune: 6_835_099.97,
  ceres: 62.6284,
  vesta: 17.2882,
} as const;

/** A body with a gravitational parameter in `GM`. */
export type Centre = keyof typeof GM;

/**
 * Where a spacecraft is left once its data ends (ADR 0022): its state at its last sample
 * (`epoch`, TDB seconds since J2000), relative to the body whose gravity rules there.
 */
export type Coast = {
  center: Centre;
  epoch: number;
  /** Position (km) and velocity (km/s) relative to `center`, ecliptic J2000. */
  state: readonly [x: number, y: number, z: number, vx: number, vy: number, vz: number];
};

/**
 * How long one round takes on the two-body orbit a body at `r` (km) moving at `v` (km/s)
 * is on around a centre of gravitational parameter `mu` (km³/s²), in seconds; `null` on an
 * escape (a hyperbola: Voyager leaving the Sun), which never comes round.
 * @example orbitalPeriod([KM_PER_AU, 0, 0], [0, 29.78, 0], GM.sun) // ≈ a year
 */
export function orbitalPeriod(r: Vector3, v: Vector3, mu: number): number | null {
  const a = semiMajorAxis(r, v, mu);
  return a > 0 ? 2 * Math.PI * Math.sqrt(a ** 3 / mu) : null;
}

/** The semi-major axis, km, from vis-viva (v² = μ (2/r − 1/a)); negative on a hyperbola. */
function semiMajorAxis(r: Vector3, v: Vector3, mu: number): number {
  return 1 / (2 / length(r) - dot(v, v) / mu);
}

/**
 * How far from a body its gravity rules over the Sun's: its sphere of influence (Laplace's),
 * `d · (μ / μ☉)^(2/5)` at `distanceKm` from the Sun. Earth's is about 925,000 km.
 */
export function sphereOfInfluenceKm(distanceKm: number, mu: number): number {
  return distanceKm * (mu / GM.sun) ** 0.4;
}

/**
 * The coast that starts from a spacecraft's last sample: around the body among
 * `candidates` (heliocentric positions and velocities at that instant) whose sphere of
 * influence it's in, the smallest if several; around the Sun if none.
 * @example coastFrom(dawnAtTheEnd, [{ id: 'ceres', at, velocity }, …]) // { center: 'ceres', … }
 */
export function coastFrom(
  sample: Sample,
  candidates: readonly { id: Centre; at: Vector3; velocity: Vector3 }[],
): Coast {
  const [epoch, x, y, z, vx, vy, vz] = sample;
  const at: Vector3 = [x, y, z];
  const velocity: Vector3 = [vx, vy, vz];
  let best: { id: Centre; at: Vector3; velocity: Vector3; reach: number } | undefined;
  for (const candidate of candidates) {
    const reach = sphereOfInfluenceKm(length(candidate.at), GM[candidate.id]);
    const inside = length(subtract(at, candidate.at)) < reach;
    if (inside && (!best || reach < best.reach)) best = { ...candidate, reach };
  }
  const r = best ? subtract(at, best.at) : at;
  const v = best ? subtract(velocity, best.velocity) : velocity;
  return { center: best?.id ?? 'sun', epoch, state: [...r, ...v] };
}

/** Where a coast has taken its spacecraft by `t`, relative to its centre; `null` before it starts. */
export function coastOffset(coast: Coast, t: number): Vector3 | null {
  if (t < coast.epoch) return null;
  const [x, y, z, vx, vy, vz] = coast.state;
  return propagateState([x, y, z], [vx, vy, vz], GM[coast.center], t - coast.epoch).r;
}

/** Newton's method stops when the universal anomaly moves less than this, √km. */
const TOLERANCE = 1e-9;
const MAX_ITERATIONS = 60;

/**
 * Where a body at `r` (km) moving at `v` (km/s) around a centre of gravitational parameter
 * `mu` (km³/s²) is `dt` seconds later (or earlier, if negative), with only that centre's
 * gravity: on an ellipse, a parabola or a hyperbola alike, through the universal variable
 * χ and the Stumpff functions (Vallado's algorithm 8). On an ellipse, whole rounds are
 * taken off `dt` first, so years of a two-hour orbit cost no more than one.
 */
export function propagateState(
  r: Vector3,
  v: Vector3,
  mu: number,
  dt: number,
): { r: Vector3; v: Vector3 } {
  const r0 = length(r);
  const sqrtMu = Math.sqrt(mu);
  const rv = dot(r, v);
  // 1/a: positive on an ellipse, zero on a parabola, negative on a hyperbola.
  const alpha = 2 / r0 - dot(v, v) / mu;
  if (alpha > 1e-12) {
    const period = (2 * Math.PI) / (sqrtMu * alpha ** 1.5);
    dt -= period * Math.trunc(dt / period);
  }
  if (dt === 0) return { r, v };
  let chi: number;
  if (alpha > 1e-12) {
    chi = sqrtMu * dt * alpha;
  } else if (alpha < -1e-12) {
    const a = 1 / alpha;
    const sign = Math.sign(dt);
    chi =
      sign *
      Math.sqrt(-a) *
      Math.log((-2 * mu * alpha * dt) / (rv + sign * Math.sqrt(-mu * a) * (1 - r0 * alpha)));
  } else {
    // A parabola: Barker's equation gives the start.
    const h = length(cross(r, v));
    const p = (h * h) / mu;
    const s = Math.atan(1 / (3 * Math.sqrt(mu / p ** 3) * dt)) / 2;
    const w = Math.atan(Math.cbrt(Math.tan(s)));
    chi = (Math.sqrt(p) * 2) / Math.tan(2 * w);
  }
  let rNow = r0;
  let psi = 0;
  let [c2, c3] = stumpff(0);
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    psi = chi * chi * alpha;
    [c2, c3] = stumpff(psi);
    rNow = chi * chi * c2 + (rv / sqrtMu) * chi * (1 - psi * c3) + r0 * (1 - psi * c2);
    const step =
      (sqrtMu * dt - chi ** 3 * c3 - (rv / sqrtMu) * chi * chi * c2 - r0 * chi * (1 - psi * c3)) /
      rNow;
    chi += step;
    if (Math.abs(step) < TOLERANCE) break;
  }
  const f = 1 - ((chi * chi) / r0) * c2;
  const g = dt - (chi ** 3 / sqrtMu) * c3;
  const fDot = (sqrtMu / (rNow * r0)) * chi * (psi * c3 - 1);
  const gDot = 1 - ((chi * chi) / rNow) * c2;
  return {
    r: add(scale(r, f), scale(v, g)),
    v: add(scale(r, fDot), scale(v, gDot)),
  };
}

/** The Stumpff functions c₂(ψ) and c₃(ψ), which bend Kepler's equation round any conic. */
function stumpff(psi: number): [number, number] {
  if (psi > 1e-6) {
    const s = Math.sqrt(psi);
    return [(1 - Math.cos(s)) / psi, (s - Math.sin(s)) / (s * psi)];
  }
  if (psi < -1e-6) {
    const s = Math.sqrt(-psi);
    return [(1 - Math.cosh(s)) / psi, (Math.sinh(s) - s) / (s * -psi)];
  }
  return [1 / 2, 1 / 6];
}
