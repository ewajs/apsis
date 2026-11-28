import { describe, expect, it } from 'vitest';
import { distance, type Vector3 } from '../core/math.ts';
import { flightOrigin } from './flight.ts';

const AU = 1.496e8;
/** The camera's distance `eased` of the way, as the scene flies it (log scale). */
const along = (start: number, end: number, eased: number) => start * (end / start) ** eased;

describe('flightOrigin', () => {
  const juno: Vector3 = [5 * AU, 0, 0];
  const iss: Vector3 = [AU, 0, 0];

  it('starts where it looked and ends on the focus', () => {
    for (const [start, end] of [
      [8 * AU, 32_000],
      [0.3, 1.5 * AU],
    ]) {
      expect(flightOrigin(juno, iss, 0, start!, start!, end!)).toEqual(juno);
      expect(flightOrigin(juno, iss, 1, end!, start!, end!)).toEqual(iss);
    }
  });

  it('keeps the focus in view all the way in', () => {
    const [start, end] = [8 * AU, 32_000];
    for (let eased = 0; eased <= 1; eased += 0.01) {
      const camera = along(start, end, eased);
      const off = distance(flightOrigin(juno, iss, eased, camera, start, end), iss);
      // Never further from the middle than the camera is from it, a 45° angle.
      expect(off / camera).toBeLessThanOrEqual(distance(juno, iss) / start + 1e-9);
    }
  });

  it('keeps where it started in view on the way out', () => {
    const [start, end] = [0.3, 1.5 * AU];
    for (let eased = 0; eased <= 1; eased += 0.01) {
      const camera = along(start, end, eased);
      const off = distance(flightOrigin(iss, juno, eased, camera, start, end), iss);
      expect(off).toBeLessThanOrEqual(camera * (distance(iss, juno) / end) + 1e-6);
    }
  });
});
