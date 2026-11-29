/**
 * Where the view looks when the focus has no position at the shown instant (see
 * docs/guides/scene.md, "When the focus has no position"). Pure.
 */
import { add, subtract, type Vector3 } from '../core/math.ts';

/** Where the focus was last seen (heliocentric km), and its parent then, if it has one. */
export type Sighting = { at: Vector3; parentAt?: Vector3 | undefined };

/**
 * Where to keep looking while the focus has no position: where it was last seen, carried
 * along with its parent since (`parentAt`, now), so the ISS past its data's few days
 * leaves the view on Earth, not on the empty spot Earth has moved on from. `null` when
 * it hasn't been seen since it became the focus.
 */
export function heldFocus(
  last: Sighting | undefined,
  parentAt: Vector3 | undefined,
): Vector3 | null {
  if (!last) return null;
  if (!last.parentAt || !parentAt) return last.at;
  return add(parentAt, subtract(last.at, last.parentAt));
}
