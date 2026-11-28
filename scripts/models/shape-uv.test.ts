import { SphereGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { mapLikeSphere, parseObj, smoothNormals, sphereUv, toSphereFrame } from './shape-uv.ts';

describe('sphereUv', () => {
  it('matches three’s SphereGeometry, vertex for vertex', () => {
    const sphere = new SphereGeometry(1, 16, 8);
    const position = sphere.getAttribute('position');
    const uv = sphere.getAttribute('uv');
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
      // The poles and the seam are where the sphere has several u for one point.
      if (Math.abs(y) > 0.999 || (Math.abs(z) < 1e-6 && x > 0)) continue;
      const [u, v] = sphereUv(x, y, z);
      expect(u).toBeCloseTo(uv.getX(i), 5);
      expect(v).toBeCloseTo(uv.getY(i), 5);
    }
  });
});

describe('toSphereFrame', () => {
  it('puts longitude 0 on +x, 90° east on −z and north on +y, scaled', () => {
    const mesh = {
      positions: new Float32Array([10, 0, 0, 0, 10, 0, 0, 0, 10]),
      indices: new Uint32Array([0, 1, 2]),
    };
    // (−0 and 0 alike.)
    const turned = Array.from(toSphereFrame(mesh, 10).positions, (n) => n + 0);
    expect(turned).toEqual([1, 0, 0, 0, 0, -1, 0, 1, 0]);
  });
});

describe('mapLikeSphere', () => {
  it('copies vertices across the map’s edge so no triangle spans the whole map', () => {
    // A triangle straddling longitude 180° (the sphere's −x), just either side of it.
    const mesh = {
      positions: new Float32Array([-1, 0, 0.05, -1, 0, -0.05, -1, 0.1, 0]),
      indices: new Uint32Array([0, 1, 2]),
    };
    const mapped = mapLikeSphere(mesh);
    const us = Array.from(mapped.indices).map((i) => mapped.uvs[2 * i]!);
    expect(Math.max(...us) - Math.min(...us)).toBeLessThan(0.1);
    expect(mapped.positions.length).toBeGreaterThan(mesh.positions.length);
  });
});

describe('parseObj', () => {
  it('reads vertices and faces, polygons as fans, with or without slashes', () => {
    const mesh = parseObj('# x\nv 0 0 0\nv 1 0 0\n  v 1 1 0\nv 0 1 0\n  f 1/1 2/2 3/3 4/4\n');
    expect(mesh.positions.length).toBe(12);
    expect(Array.from(mesh.indices)).toEqual([0, 1, 2, 0, 2, 3]);
  });
});

describe('smoothNormals', () => {
  it('points a sphere’s normals outwards, along its radii', () => {
    const sphere = new SphereGeometry(1, 24, 12).toNonIndexed();
    const position = sphere.getAttribute('position');
    // Welded back to shared vertices, so each normal averages its neighbours.
    const keys = new Map<string, number>();
    const positions: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i < position.count; i++) {
      const xyz = [position.getX(i), position.getY(i), position.getZ(i)];
      const key = xyz.map((n) => n.toFixed(5)).join();
      if (!keys.has(key)) {
        keys.set(key, positions.length / 3);
        positions.push(...xyz);
      }
      indices.push(keys.get(key)!);
    }
    const mesh = { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
    const normals = smoothNormals(mesh);
    for (let i = 0; i < positions.length; i += 3) {
      const along = [0, 1, 2].reduce((sum, k) => sum + positions[i + k]! * normals[i + k]!, 0);
      expect(along).toBeGreaterThan(0.98);
    }
  });
});
