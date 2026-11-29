import { describe, expect, it } from 'vitest';
import { eccentricAnomaly } from './elements.ts';
import { cross, distance, dot, length, type Vector3 } from './math.ts';
import {
  coastFrom,
  coastOffset,
  GM,
  orbitalPeriod,
  propagateState,
  sphereOfInfluenceKm,
} from './two-body.ts';
import { KM_PER_AU } from './units.ts';

const DAY = 86_400;
const mu = GM.sun;

/** Energy and angular momentum per unit mass: what two-body motion keeps. */
function invariants(r: Vector3, v: Vector3) {
  return { energy: dot(v, v) / 2 - mu / length(r), h: cross(r, v) };
}

describe('the period of an orbit', () => {
  it('is a year for Earth, about 88 days for Mercury', () => {
    const year = orbitalPeriod([KM_PER_AU, 0, 0], [0, 29.7847, 0], mu)!;
    expect(year / DAY).toBeCloseTo(365.25, 0);
    const r = 0.387098 * KM_PER_AU;
    const mercury = orbitalPeriod([0, r, 0], [-Math.sqrt(mu / r), 0, 0], mu)!;
    expect(mercury / DAY).toBeCloseTo(87.97, 1);
  });

  it('is none on an escape', () => {
    // Voyager 1: 163 AU out at 16.9 km/s, far past the Sun's escape speed there.
    expect(orbitalPeriod([163 * KM_PER_AU, 0, 0], [16.9, 0, 0], mu)).toBeNull();
  });
});

describe('two-body propagation', () => {
  it('goes a quarter of the way round a circle in a quarter of its period', () => {
    const R = KM_PER_AU;
    const speed = Math.sqrt(mu / R);
    const period = 2 * Math.PI * Math.sqrt(R ** 3 / mu);
    const { r, v } = propagateState([R, 0, 0], [0, speed, 0], mu, period / 4);
    expect(distance(r, [0, R, 0])).toBeLessThan(1e-3);
    expect(distance(v, [-speed, 0, 0])).toBeLessThan(1e-9);
  });

  it('follows Kepler’s equation on a long ellipse, forwards and back', () => {
    // From periapsis, e = 0.6: where the mean anomaly says it should be.
    const [q, e] = [0.5 * KM_PER_AU, 0.6];
    const a = q / (1 - e);
    const n = Math.sqrt(mu / a ** 3);
    for (const dt of [10 * DAY, 200 * DAY, -75 * DAY]) {
      const E = eccentricAnomaly(n * dt, e);
      const expected: Vector3 = [a * (Math.cos(E) - e), a * Math.sqrt(1 - e * e) * Math.sin(E), 0];
      const { r } = propagateState([q, 0, 0], [0, Math.sqrt((mu * (1 + e)) / q), 0], mu, dt);
      expect(distance(r, expected)).toBeLessThan(1);
    }
  });

  it('follows the hyperbolic Kepler equation on an escape', () => {
    const [q, e] = [1.2 * KM_PER_AU, 1.8];
    const a = q / (1 - e); // negative
    const n = Math.sqrt(mu / -(a ** 3));
    for (const dt of [30 * DAY, 3_000 * DAY, -400 * DAY]) {
      // e sinh H − H = n dt, by Newton.
      let H = Math.asinh((n * dt) / e);
      for (let i = 0; i < 50; i++) H -= (e * Math.sinh(H) - H - n * dt) / (e * Math.cosh(H) - 1);
      const expected: Vector3 = [
        -a * (e - Math.cosh(H)),
        -a * Math.sqrt(e * e - 1) * Math.sinh(H),
        0,
      ];
      const { r } = propagateState([q, 0, 0], [0, Math.sqrt((mu * (1 + e)) / q), 0], mu, dt);
      expect(distance(r, expected) / length(expected)).toBeLessThan(1e-9);
    }
  });

  it('keeps energy and angular momentum, across thousands of rounds', () => {
    // A tilted two-hour orbit around Mars, ten years on.
    const r0: Vector3 = [3_700, 1_200, 800];
    const v0: Vector3 = [-0.9, 3.1, 1.2];
    const { r, v } = propagateState(r0, v0, GM.mars, 10 * 365.25 * DAY);
    const energy = (rr: Vector3, vv: Vector3) => dot(vv, vv) / 2 - GM.mars / length(rr);
    expect(energy(r, v)).toBeCloseTo(energy(r0, v0), 9);
    expect(distance(cross(r, v), cross(r0, v0)) / length(cross(r0, v0))).toBeLessThan(1e-9);
  });

  it('keeps them on an escape too', () => {
    const r0: Vector3 = [80 * KM_PER_AU, 10 * KM_PER_AU, 5 * KM_PER_AU];
    const v0: Vector3 = [11, 2, 1.5];
    const { r, v } = propagateState(r0, v0, mu, 40 * 365.25 * DAY);
    const [start, end] = [invariants(r0, v0), invariants(r, v)];
    expect(end.energy).toBeCloseTo(start.energy, 9);
    expect(distance(end.h, start.h) / length(start.h)).toBeLessThan(1e-9);
    expect(length(r)).toBeGreaterThan(length(r0));
  });
});

describe('spheres of influence', () => {
  it('reach about 925,000 km round Earth and 48 million km round Jupiter', () => {
    expect(sphereOfInfluenceKm(KM_PER_AU, GM.earth)).toBeCloseTo(925_000, -4);
    expect(sphereOfInfluenceKm(5.2 * KM_PER_AU, GM.jupiter) / 1e6).toBeCloseTo(48, 0);
  });
});

describe('a coast', () => {
  const mars = {
    id: 'mars' as const,
    at: [1.5 * KM_PER_AU, 0, 0] as Vector3,
    velocity: [0, 24, 0] as Vector3,
  };
  const earth = {
    id: 'earth' as const,
    at: [0, KM_PER_AU, 0] as Vector3,
    velocity: [-29.8, 0, 0] as Vector3,
  };

  it('circles the planet whose sphere of influence its spacecraft was in', () => {
    const coast = coastFrom([100, 1.5 * KM_PER_AU + 4_000, 0, 0, 0, 24 + 3.3, 0], [earth, mars]);
    expect(coast.center).toBe('mars');
    expect(coast.epoch).toBe(100);
    expect(coast.state.map((x) => Math.round(x * 10) / 10)).toEqual([4_000, 0, 0, 0, 3.3, 0]);
  });

  it('circles the Sun out in the open', () => {
    const sample = [0, 80 * KM_PER_AU, 0, 0, 12, 0, 0] as const;
    expect(coastFrom(sample, [earth, mars])).toEqual({
      center: 'sun',
      epoch: 0,
      state: [80 * KM_PER_AU, 0, 0, 12, 0, 0],
    });
  });

  it('starts where its data ended, and not before', () => {
    // 50 km/s at 1 AU: past the Sun's escape speed there (42 km/s).
    const coast = coastFrom([1_000, KM_PER_AU, 0, 0, 0, 50, 0], []);
    expect(coastOffset(coast, 999)).toBeNull();
    expect(distance(coastOffset(coast, 1_000)!, [KM_PER_AU, 0, 0])).toBeLessThan(1e-6);
    // Ten years on, well on its way out.
    const later = coastOffset(coast, 1_000 + 10 * 365.25 * DAY)!;
    expect(length(later)).toBeGreaterThan(10 * KM_PER_AU);
  });
});
