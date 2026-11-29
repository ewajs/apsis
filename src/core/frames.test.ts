import { describe, expect, it } from 'vitest';
import { galacticAxes, PAIR_SPAN, pairFrame, pairInView, toScene, type Axes } from './frames.ts';
import {
  add,
  combine,
  cross,
  dot,
  length,
  radians,
  scale,
  subtract,
  type Vector3,
} from './math.ts';

// −0 and +0 are the same position; `toEqual` tells them apart, so normalise.
const plain = (v: Vector3) => v.map((n) => n + 0);

describe('toScene', () => {
  it('puts ecliptic north up', () => {
    expect(plain(toScene([0, 0, 1]))).toEqual([0, 1, 0]);
  });

  it('is a rotation, not a mirror: x × y still gives z', () => {
    const [x, y, z] = [toScene([1, 0, 0]), toScene([0, 1, 0]), toScene([0, 0, 1])];
    expect(plain(cross(x, y))).toEqual(plain(z));
  });
});

describe('the floating origin', () => {
  // Neptune is about 4.5 billion km from the Sun. A 32-bit float there can only step
  // by 256–512 km: a ship near Neptune would visibly jump between those steps.
  const neptune: Vector3 = [4_476_123_456.789, -123_456_789.123, 98_765_432.1];
  const nearby: Vector3 = [neptune[0] + 30_000.25, neptune[1] - 12_000.5, neptune[2] + 7.75];

  it('loses hundreds of km when absolute positions go to the GPU', () => {
    const error = Math.abs(Math.fround(nearby[0]) - nearby[0]);
    expect(error).toBeGreaterThan(1);
  });

  it('keeps metres when positions are made relative first', () => {
    for (const value of subtract(nearby, neptune)) {
      expect(Math.abs(Math.fround(value) - value)).toBeLessThan(0.01);
    }
  });
});

describe('galacticAxes', () => {
  const { centre, north, east } = galacticAxes();

  it('are perpendicular unit vectors, right-handed', () => {
    for (const axis of [centre, north, east]) expect(length(axis)).toBeCloseTo(1, 9);
    expect(dot(centre, north)).toBeCloseTo(0, 6);
    cross(north, centre).forEach((v, i) => expect(v).toBeCloseTo(east[i]!, 9));
  });

  it('put the galactic centre just south of the ecliptic, in Sagittarius', () => {
    // Ecliptic longitude about 266.8°, latitude about −5.6°.
    const latitude = (Math.asin(centre[2]) * 180) / Math.PI;
    const longitude = ((Math.atan2(centre[1], centre[0]) * 180) / Math.PI + 360) % 360;
    expect(latitude).toBeCloseTo(-5.6, 0);
    expect(longitude).toBeCloseTo(266.8, 0);
  });

  it('tilt the galactic plane about 60° to the ecliptic', () => {
    const tilt = (Math.acos(north[2]) * 180) / Math.PI;
    expect(tilt).toBeCloseTo(60.2, 0);
  });
});

describe('pairFrame', () => {
  /** A vector's coordinates along the frame's axes. */
  const inFrame = ({ x, y, z }: Axes, v: Vector3): Vector3 => [dot(v, x), dot(v, y), dot(v, z)];
  const expectClose = (actual: Vector3, expected: Vector3, digits = 9) =>
    actual.forEach((value, i) => expect(value).toBeCloseTo(expected[i]!, digits));
  const expectAxes = (axes: Axes | null): Axes => {
    expect(axes).not.toBeNull();
    const { x, y, z } = axes!;
    for (const axis of [x, y, z]) expect(length(axis)).toBeCloseTo(1, 12);
    expect(dot(x, y)).toBeCloseTo(0, 12);
    expect(dot(x, z)).toBeCloseTo(0, 12);
    expectClose(cross(x, y), z, 12);
    return axes!;
  };

  /**
   * A circular orbit of radius `r` km, inclined `inclinationDeg` to the ecliptic about
   * the x axis, `angleDeg` round from the node: position and velocity (prograde, unless
   * `retrograde`).
   */
  function circular(r: number, inclinationDeg: number, angleDeg: number, retrograde = false) {
    const i = radians(inclinationDeg);
    const [u, w]: [Vector3, Vector3] = [
      [1, 0, 0],
      [0, Math.cos(i), Math.sin(i)],
    ];
    const a = radians(angleDeg);
    const position = combine(r * Math.cos(a), u, r * Math.sin(a), w);
    const velocity = combine(-Math.sin(a), u, Math.cos(a), w);
    return { position, velocity: retrograde ? scale(velocity, -1) : velocity };
  }

  it('points x at the body, z up out of a prograde orbit in the ecliptic', () => {
    const { x, y, z } = expectAxes(pairFrame([7_000, 0, 0], [0, 7.5, 0]));
    expectClose(x, [1, 0, 0]);
    expectClose(y, [0, 1, 0]);
    expectClose(z, [0, 0, 1]);
  });

  it('keeps the parent in the same place, all the way round an inclined orbit', () => {
    // The ISS's orbit is about 52° to Earth's equator, which is 23° to the ecliptic.
    for (const angle of [0, 37, 90, 181, 270, 333]) {
      const { position, velocity } = circular(6_800, 75, angle);
      const frame = expectAxes(pairFrame(position, velocity));
      // The parent sits at minus the body's position: always straight down −x.
      expectClose(inFrame(frame, scale(position, -1)), [-6_800, 0, 0], 6);
      // The velocity is always along +y: the orbit's plane is level.
      expectClose(inFrame(frame, velocity), [0, 1, 0]);
    }
  });

  it('turns the orbit normal to the side nearer ecliptic north', () => {
    const { position, velocity } = circular(354_759, 157, 40, false);
    const { z } = expectAxes(pairFrame(position, velocity));
    expect(z[2]).toBeGreaterThan(0);
    expectClose(z, [0, Math.sin(radians(23)), Math.cos(radians(23))]);
  });

  it('sees a retrograde orbit from the north, so the body goes the other way along y', () => {
    const { position, velocity } = circular(1_000, 10, 60, true);
    const frame = expectAxes(pairFrame(position, velocity));
    expect(frame.z[2]).toBeGreaterThan(0);
    expectClose(inFrame(frame, velocity), [0, -1, 0]);
  });

  it('depends only on the directions, not the units or the sizes', () => {
    const { position, velocity } = circular(2e8, 2, 123);
    const a = expectAxes(pairFrame(position, velocity));
    const b = expectAxes(pairFrame(scale(position, 1e-3), scale(velocity, 60)));
    for (const key of ['x', 'y', 'z'] as const) expectClose(a[key], b[key]);
  });

  it('is precise for a planet a minute apart, from heliocentric km', () => {
    // How the scene gets a planet's motion: two positions 60 s apart, 1.5e8 km out.
    const { position, velocity } = circular(1.496e8, 0, 10);
    const later = add(position, scale(velocity, 30 * 60)); // 30 km/s for a minute
    const { z } = expectAxes(pairFrame(position, subtract(later, position)));
    expectClose(z, [0, 0, 1], 9);
  });

  it('falls back to ecliptic north when the motion is straight along the line', () => {
    const { x, z } = expectAxes(pairFrame([3, 4, 0], [6, 8, 0]));
    expectClose(x, [0.6, 0.8, 0]);
    expectClose(z, [0, 0, 1]);
    expectAxes(pairFrame([1, 1, 1], [0, 0, 0]));
  });

  it('still has axes for a body straight over its parent’s ecliptic pole, not moving', () => {
    const { x } = expectAxes(pairFrame([0, 0, -5], [0, 0, 0]));
    expectClose(x, [0, 0, -1]);
  });

  it('has none for a body on its parent', () => {
    expect(pairFrame([0, 0, 0], [1, 0, 0])).toBeNull();
  });
});

describe('pairInView', () => {
  const io = [421_800, 778_000_000];

  it('turns with the focus and its parent while the camera is near them', () => {
    expect(pairInView(io, 21_800)).toBe(0);
    expect(pairInView(io, PAIR_SPAN * io[0]!)).toBe(0);
  });

  it('turns with the next pair up once the camera is far beyond the first', () => {
    expect(pairInView(io, PAIR_SPAN * io[0]! + 1)).toBe(1);
    expect(pairInView(io, 7.8 * 1.496e8)).toBe(1);
  });

  it('turns with nothing (the stars) beyond every pair', () => {
    expect(pairInView(io, PAIR_SPAN * io[1]! * 2)).toBe(-1);
    expect(pairInView([], 1)).toBe(-1);
  });
});
