/**
 * The speed slider (step 10.3): one control for how fast time goes and which way. Pause
 * in the middle, forwards to the right and backwards to the left, each side logarithmic
 * from real time to a year per second, with sticky detents at the named speeds. And the
 * speed play starts at, suited to what's in view. Pure. See docs/guides/time.md.
 *
 * Positions run from −1 (a year a second, backwards) through 0 (paused) to 1.
 */
import { SPEEDS } from './playback.ts';

/** The detents, slowest first: real time, a minute, an hour, a day, a week, a month, a year per second. */
export const DETENTS: readonly number[] = [
  SPEEDS.realTime,
  SPEEDS.minute,
  SPEEDS.hour,
  SPEEDS.day,
  SPEEDS.week,
  SPEEDS.month,
  SPEEDS.year,
];

/** The fastest rate, at either end: a year per second. */
const FASTEST = SPEEDS.year;
/** Half-width of the pause in the middle, as a position: a thumb dropped there pauses. */
export const PAUSE_ZONE = 0.06;
/**
 * How close to a detent, in position, the thumb snaps to it: about 2.5% of the slider,
 * enough to find one by feel, small enough to leave the speeds between reachable.
 */
const SNAP = 0.025;
/** How long one round of the focus about its parent should take when play starts, in s. */
export const ORBIT_PLAY_SECONDS = 10;

/** The position (0 to 1) of a rate of `magnitude` (1 to a year a second) on one side. */
function sideOf(magnitude: number): number {
  return Math.log(magnitude) / Math.log(FASTEST);
}

/**
 * The rate at a position on the slider, in simulated seconds per real second (negative
 * backwards, 0 paused), snapped to the nearest detent when close to one.
 * @example rateAt(0.03) // 0: the pause
 */
export function rateAt(position: number): number {
  const along = Math.abs(position);
  if (along < PAUSE_ZONE) return 0;
  const side = Math.min(1, (along - PAUSE_ZONE) / (1 - PAUSE_ZONE));
  const detent = DETENTS.find((rate) => Math.abs(sideOf(rate) - side) <= SNAP);
  return Math.sign(position) * (detent ?? FASTEST ** side);
}

/**
 * Where a rate sits on the slider: the inverse of `rateAt`. Rates slower than real time
 * sit at real time, faster than a year a second at the end.
 */
export function positionOf(rate: number): number {
  if (rate === 0) return 0;
  const magnitude = Math.min(FASTEST, Math.max(1, Math.abs(rate)));
  return Math.sign(rate) * (PAUSE_ZONE + (1 - PAUSE_ZONE) * sideOf(magnitude));
}

/**
 * The detent next to `rate` in a direction (+1 faster forwards, −1 towards backwards),
 * across the pause: what the arrow keys step to. Stays at the ends.
 * @example stepRate(0, 1) // 1: from the pause to real time
 */
export function stepRate(rate: number, direction: 1 | -1): number {
  const all = [...DETENTS.map((detent) => -detent).reverse(), 0, ...DETENTS];
  const next =
    direction > 0 ? all.find((detent) => detent > rate) : all.findLast((detent) => detent < rate);
  return next ?? rate;
}

/**
 * The speed play starts at: one round of the focus about its parent in about
 * `ORBIT_PLAY_SECONDS`, rounded down to a detent (the ISS's 92 minutes: a minute a
 * second; Io's 42 hours: an hour a second). With no period (an escape trajectory, nothing
 * known), the fastest.
 * @param periodSeconds The focus's orbital period about its parent, in seconds.
 */
export function suggestedRate(periodSeconds: number | null): number {
  if (periodSeconds === null || !(periodSeconds > 0)) return FASTEST;
  const wanted = periodSeconds / ORBIT_PLAY_SECONDS;
  return DETENTS.findLast((detent) => detent <= wanted) ?? SPEEDS.realTime;
}
