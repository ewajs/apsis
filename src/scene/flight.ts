/**
 * Where a flight looks, part of the way (ADR 0005, docs/guides/scene.md). Pure.
 *
 * The camera's distance changes by equal factors (log scale), so a dive across ten
 * orders of magnitude takes its time at every scale. What it looks at, the origin, has
 * to keep pace: moved linearly, a flight from Juno to the ISS still looks 200,000 km
 * off the station when the camera is 50,000 km from it, and the station rushes in on
 * the last frame. So the origin's offset scales with the camera's distance.
 */
import { add, scale, subtract, type Vector3 } from '../core/math.ts';

/**
 * The point a flight looks at, `eased` of the way (0 to 1) from `from` (what it looked
 * at) to `focus` (where it goes), with the camera `distance` from it, having started
 * `startDistance` away and ending `endDistance` away.
 *
 * Flying in, the offset to the focus shrinks with the camera's distance, so the focus
 * stays in view as it grows. Flying out is the same path backwards: the view holds on
 * where it started until the camera is far enough to take in where it's going.
 */
export function flightOrigin(
  from: Vector3,
  focus: Vector3,
  eased: number,
  distance: number,
  startDistance: number,
  endDistance: number,
): Vector3 {
  if (endDistance <= startDistance) {
    const left = (1 - eased) * Math.min(1, distance / startDistance);
    return add(focus, scale(subtract(from, focus), left));
  }
  const gone = eased * Math.min(1, distance / endDistance);
  return add(from, scale(subtract(focus, from), gone));
}
