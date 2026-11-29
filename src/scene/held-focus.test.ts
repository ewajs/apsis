import { describe, expect, it } from 'vitest';
import type { Vector3 } from '../core/math.ts';
import { heldFocus } from './held-focus.ts';

describe('heldFocus', () => {
  const earthThen: Vector3 = [1.5e8, 0, 0];
  const issThen: Vector3 = [1.5e8 + 6_800, 0, 0];

  it('has nothing to hold before the focus is seen', () => {
    expect(heldFocus(undefined, earthThen)).toBeNull();
  });

  it('carries the last sighting along with its parent', () => {
    // Ten days on, Earth has moved some 26 million km; the view stays beside it.
    const earthNow: Vector3 = [1.48e8, 2.6e7, 0];
    expect(heldFocus({ at: issThen, parentAt: earthThen }, earthNow)).toEqual([
      1.48e8 + 6_800,
      2.6e7,
      0,
    ]);
  });

  it('holds where it was seen without a parent, or without the parent’s position', () => {
    expect(heldFocus({ at: issThen }, [0, 0, 0])).toEqual(issThen);
    expect(heldFocus({ at: issThen, parentAt: earthThen }, undefined)).toEqual(issThen);
  });
});
