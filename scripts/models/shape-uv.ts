/**
 * A shape model made ready for the scene's sphere (docs/guides/close-ups.md): turned into
 * the frame of three's `SphereGeometry`, and given the sphere's own texture coordinates,
 * so a body's equirectangular map, its turning (`sphereBasis`) and facing its planet work
 * on the shape exactly as on the sphere. Pure.
 */

/** A triangle mesh: positions `[x, y, z, …]` and three indices per triangle. */
export type Mesh = { positions: Float32Array; indices: Uint32Array };

/** A mesh with texture coordinates `[u, v, …]` and smooth normals `[x, y, z, …]`. */
export type MappedMesh = Mesh & { uvs: Float32Array; normals: Float32Array };

/**
 * Smooth vertex normals: each the sum of its triangles' normals, weighted by their area
 * (the cross product's length), then made unit length.
 */
export function smoothNormals(mesh: Mesh): Float32Array {
  const { positions: p, indices } = mesh;
  const normals = new Float32Array(p.length);
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = [3 * indices[t]!, 3 * indices[t + 1]!, 3 * indices[t + 2]!];
    const [ux, uy, uz] = [p[b]! - p[a]!, p[b + 1]! - p[a + 1]!, p[b + 2]! - p[a + 2]!];
    const [vx, vy, vz] = [p[c]! - p[a]!, p[c + 1]! - p[a + 1]!, p[c + 2]! - p[a + 2]!];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const corner of [a, b, c]) {
      for (let k = 0; k < 3; k++) normals[corner + k]! += n[k]!;
    }
  }
  for (let i = 0; i < normals.length; i += 3) {
    const length = Math.hypot(normals[i]!, normals[i + 1]!, normals[i + 2]!) || 1;
    for (let k = 0; k < 3; k++) normals[i + k]! /= length;
  }
  return normals;
}

/**
 * Turns a mesh from a body's own frame (x towards longitude 0, y towards 90° east, z
 * towards the north pole) into the sphere's (longitude 0 along +x, 90° east along −z,
 * north along +y; sphere-basis.ts), scaled by `1 / radius`.
 */
export function toSphereFrame(mesh: Mesh, radius: number): Mesh {
  const positions = new Float32Array(mesh.positions.length);
  for (let i = 0; i < positions.length; i += 3) {
    const [x, y, z] = [mesh.positions[i]!, mesh.positions[i + 1]!, mesh.positions[i + 2]!];
    positions.set([x / radius, z / radius, -y / radius], i);
  }
  return { positions, indices: mesh.indices };
}

/**
 * The sphere's texture coordinates for a point in its frame: `u` from longitude (0 at
 * −180°, ½ at 0°), `v` from latitude (1 at the north pole), as `SphereGeometry` lays out
 * an equirectangular map.
 */
export function sphereUv(x: number, y: number, z: number): [number, number] {
  const r = Math.hypot(x, y, z) || 1;
  const phi = Math.atan2(z, -x);
  const u = (phi < 0 ? phi + 2 * Math.PI : phi) / (2 * Math.PI);
  const v = 1 - Math.acos(Math.max(-1, Math.min(1, y / r))) / Math.PI;
  return [u, v];
}

/**
 * Gives a mesh in the sphere's frame its texture coordinates and smooth normals. A triangle across the
 * map's edge (longitude ±180°) would smear the whole map across itself: its vertices on
 * the near side get copies a whole map width over (u + 1), drawn with the texture
 * repeating.
 */
export function mapLikeSphere(mesh: Mesh): MappedMesh {
  const count = mesh.positions.length / 3;
  const positions = Array.from(mesh.positions);
  // Before the seam's copies, so a copy shares its original's normal: no line in the light.
  const normals = Array.from(smoothNormals(mesh));
  const uvs: number[] = [];
  for (let i = 0; i < count; i++) {
    uvs.push(...sphereUv(positions[3 * i]!, positions[3 * i + 1]!, positions[3 * i + 2]!));
  }
  const indices = Array.from(mesh.indices);
  /** Copies of seam vertices, shifted a map width over: original index → copy's. */
  const shifted = new Map<number, number>();
  for (let t = 0; t < indices.length; t += 3) {
    const corners = [indices[t]!, indices[t + 1]!, indices[t + 2]!];
    const us = corners.map((i) => uvs[2 * i]!);
    if (Math.max(...us) - Math.min(...us) <= 0.5) continue;
    corners.forEach((i, k) => {
      if (uvs[2 * i]! >= 0.5) return;
      let copy = shifted.get(i);
      if (copy === undefined) {
        copy = positions.length / 3;
        positions.push(positions[3 * i]!, positions[3 * i + 1]!, positions[3 * i + 2]!);
        normals.push(normals[3 * i]!, normals[3 * i + 1]!, normals[3 * i + 2]!);
        uvs.push(uvs[2 * i]! + 1, uvs[2 * i + 1]!);
        shifted.set(i, copy);
      }
      indices[t + k] = copy;
    });
  }
  return {
    positions: new Float32Array(positions),
    uvs: new Float32Array(uvs),
    normals: new Float32Array(normals),
    indices: new Uint32Array(indices),
  };
}

/**
 * Reads a Wavefront OBJ's vertices and faces (polygons as fans; texture and normal
 * indices ignored).
 */
export function parseObj(text: string): Mesh {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const raw of text.split('\n')) {
    // Some exporters indent every line (ESA's SPICE kernels).
    const line = raw.trimStart();
    if (line.startsWith('v ')) {
      const [, x, y, z] = line.trim().split(/\s+/);
      positions.push(Number(x), Number(y), Number(z));
    } else if (line.startsWith('f ')) {
      const corners = line
        .trim()
        .split(/\s+/)
        .slice(1)
        .map((corner) => Number(corner.split('/')[0]) - 1);
      for (let k = 1; k + 1 < corners.length; k++) {
        indices.push(corners[0]!, corners[k]!, corners[k + 1]!);
      }
    }
  }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}

/**
 * Reads a shape given as radii on a latitude–longitude grid (P. Stooke's models in the
 * PDS): one `longitude latitude radius` per line, in degrees and km, every few degrees,
 * the 360° column repeating 0°. Makes a vertex at each grid point (one at each pole)
 * and two triangles per cell, facing out, in the body's frame (x towards longitude 0,
 * y towards 90° east, z north). With `west`, longitudes count westward, as Stooke's
 * satellites have them.
 */
export function parseRadiusGrid(text: string, { west }: { west: boolean }): Mesh {
  const radii = new Map<string, number>();
  const lons = new Set<number>();
  const lats = new Set<number>();
  for (const line of text.split('\n')) {
    const fields = line.trim().split(/\s+/).map(Number);
    if (fields.length !== 3 || fields.some(Number.isNaN)) continue;
    const [lon, lat, radius] = fields as [number, number, number];
    // East longitudes, 0 to 360.
    const east = (((west ? -lon : lon) % 360) + 360) % 360;
    lons.add(east);
    lats.add(lat);
    radii.set(`${east} ${lat}`, radius);
  }
  const lonList = [...lons].sort((a, b) => a - b);
  const latList = [...lats].sort((a, b) => a - b).filter((lat) => Math.abs(lat) < 90);
  const positions: number[] = [];
  const indices: number[] = [];
  const at = (lon: number, lat: number, radius: number) => {
    const [l, b] = [(lon * Math.PI) / 180, (lat * Math.PI) / 180];
    positions.push(
      radius * Math.cos(b) * Math.cos(l),
      radius * Math.cos(b) * Math.sin(l),
      radius * Math.sin(b),
    );
    return positions.length / 3 - 1;
  };
  const radius = (lon: number, lat: number) => {
    const r = radii.get(`${lon} ${lat}`);
    if (r === undefined) throw new Error(`radius grid: no radius at ${lon}°, ${lat}°`);
    return r;
  };
  const mean = (lat: number) =>
    lonList.reduce((sum, lon) => sum + (radii.get(`${lon} ${lat}`) ?? 0), 0) / lonList.length;
  const rows = latList.map((lat) => lonList.map((lon) => at(lon, lat, radius(lon, lat))));
  const south = at(0, -90, mean(-90));
  const north = at(0, 90, mean(90));
  const n = lonList.length;
  // Counter-clockwise seen from outside: east is to the right, north up.
  for (let j = 0; j + 1 < rows.length; j++) {
    for (let i = 0; i < n; i++) {
      const [a, b] = [rows[j]![i]!, rows[j]![(i + 1) % n]!];
      const [c, d] = [rows[j + 1]![(i + 1) % n]!, rows[j + 1]![i]!];
      indices.push(a, b, c, a, c, d);
    }
  }
  for (let i = 0; i < n; i++) {
    const [first, last] = [rows[0]!, rows[rows.length - 1]!];
    indices.push(south, first[(i + 1) % n]!, first[i]!);
    indices.push(north, last[i]!, last[(i + 1) % n]!);
  }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}
