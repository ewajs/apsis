/**
 * Builds the irregular bodies' real shapes (docs/guides/close-ups.md): `npm run shapes`.
 *
 * Reads `data/shapes.yaml`; for each body, downloads its published shape model once (into
 * `.cache/shapes/`, or put there by hand) or builds our approximate one in Blender;
 * simplifies it to its triangle budget, turns it into the scene's unit
 * sphere's frame and size with the sphere's texture coordinates (`shape-uv.ts`), and
 * writes `public/models/bodies/<id>.glb` (Meshopt-compressed) and
 * `public/models/bodies/index.json`.
 *
 *   npm run shapes                  every shape
 *   npm run shapes -- --id phobos   one
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { quantize, reorder, simplify, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { format, resolveConfig } from 'prettier';
import { parse } from 'yaml';
import { readObjects } from '../data/objects.ts';
import { parseShapeIndex, type ShapeEntry } from '../../src/core/shapes.ts';
import { mapLikeSphere, parseObj, parseRadiusGrid, toSphereFrame, type Mesh } from './shape-uv.ts';

/** One line of `data/shapes.yaml`. */
type Recipe = {
  id: string;
  /**
   * A direct download of the shape model, in km in the body's own frame: an OBJ, or radii
   * on a latitude–longitude grid (`.tab`, P. Stooke's). Kept in `.cache/shapes/` as
   * `<id>.obj` or `<id>.tab`, where it can also be put by hand when the archive turns
   * scripts away.
   */
  url?: string;
  /** Which way a radius grid's longitudes count. */
  longitudes?: 'east' | 'west';
  /**
   * Ours, approximate, where no shape was published: built in Blender by
   * `scripts/models/blender/<id>.py`, which writes an OBJ in km in the body's frame.
   */
  blender?: boolean;
  page: string;
  credit: string;
  licence: string;
  /** At most this many triangles. */
  triangles: number;
};

const OUT = 'public/models/bodies';
const CACHE = '.cache/shapes';
const INDEX = `${OUT}/index.json`;

const { values } = parseArgs({ options: { id: { type: 'string' } } });
const recipes = parse(readFileSync('data/shapes.yaml', 'utf8')) as Recipe[];
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
mkdirSync(OUT, { recursive: true });
mkdirSync(CACHE, { recursive: true });

const previous = existsSync(INDEX)
  ? parseShapeIndex(JSON.parse(readFileSync(INDEX, 'utf8'))).shapes
  : [];
const entries = new Map(previous.map((entry) => [entry.id, entry]));

for (const recipe of recipes) {
  if (values.id && recipe.id !== values.id) continue;
  const object = readObjects().find((entry) => entry.id === recipe.id);
  const radius = object && object.kind !== 'spacecraft' ? object.size.radiusKm : undefined;
  if (!radius) throw new Error(`${recipe.id}: no radius in data/objects/`);
  const source = await shapeOf(recipe);
  const simplified = await simplifiedTo(source, recipe.triangles);
  const mapped = mapLikeSphere(toSphereFrame(simplified, radius));
  const file = `${recipe.id}.glb`;
  const bytes = await io.writeBinary(await toGlb(recipe.id, mapped));
  writeFileSync(`${OUT}/${file}`, bytes);
  entries.set(recipe.id, {
    id: recipe.id,
    file,
    credit: recipe.credit,
    licence: recipe.licence,
    source: recipe.page,
    ...(recipe.blender && { ours: true }),
  } satisfies ShapeEntry);
  console.log(
    `  ${recipe.id.padEnd(12)} ${source.indices.length / 3} → ${mapped.indices.length / 3} triangles, ${(bytes.byteLength / 1e6).toFixed(2)} MB`,
  );
}

const order = recipes.map((recipe) => recipe.id);
const index = {
  version: 1 as const,
  shapes: [...entries.values()].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)),
};
writeFileSync(
  INDEX,
  await format(JSON.stringify(parseShapeIndex(index), null, 2), {
    ...(await resolveConfig(INDEX)),
    parser: 'json',
  }),
);
console.log(`Wrote ${index.shapes.length} shape(s) to ${OUT}/`);

/** The shape model, in km in the body's own frame: downloaded once (or by hand), or ours. */
async function shapeOf(recipe: Recipe): Promise<Mesh> {
  if (recipe.blender) {
    const out = `${CACHE}/${recipe.id}-blender.obj`;
    execFileSync(
      'blender',
      [
        '-b',
        '--factory-startup',
        '--python-exit-code',
        '1',
        '-P',
        `scripts/models/blender/${recipe.id}.py`,
        '--',
        out,
      ],
      { stdio: ['ignore', 'ignore', 'inherit'] },
    );
    return parseObj(readFileSync(out, 'utf8'));
  }
  if (!recipe.url) throw new Error(`${recipe.id}: needs a url or blender: true`);
  const grid = recipe.url.endsWith('.tab');
  const cached = `${CACHE}/${recipe.id}.${grid ? 'tab' : 'obj'}`;
  if (!existsSync(cached)) {
    const response = await fetch(recipe.url);
    if (!response.ok) {
      throw new Error(
        `${recipe.id}: ${response.status} for ${recipe.url}; download it by hand into ${cached}`,
      );
    }
    writeFileSync(cached, await response.text());
  }
  const text = readFileSync(cached, 'utf8');
  return grid ? parseRadiusGrid(text, { west: recipe.longitudes === 'west' }) : parseObj(text);
}

/** The mesh with at most `triangles` triangles (Meshopt's simplifier keeps the outline). */
async function simplifiedTo(mesh: Mesh, triangles: number): Promise<Mesh> {
  const count = mesh.indices.length / 3;
  if (count <= triangles) return mesh;
  const document = await toGlb('shape', { ...mesh, uvs: undefined, normals: undefined });
  await document.transform(
    weld(),
    simplify({ simplifier: MeshoptSimplifier, ratio: triangles / count, error: 0.01 }),
  );
  const primitive = document.getRoot().listMeshes()[0]!.listPrimitives()[0]!;
  return {
    positions: new Float32Array(primitive.getAttribute('POSITION')!.getArray()!),
    indices: new Uint32Array(primitive.getIndices()!.getArray()!),
  };
}

/** A glTF document of one mesh: positions, and texture coordinates and normals if any. */
async function toGlb(
  name: string,
  mesh: Mesh & { uvs: Float32Array | undefined; normals: Float32Array | undefined },
): Promise<Document> {
  const document = new Document();
  const buffer = document.createBuffer();
  const accessor = (type: 'VEC2' | 'VEC3' | 'SCALAR', array: Float32Array | Uint32Array) =>
    document
      .createAccessor()
      .setType(type)
      .setArray(array as Float32Array<ArrayBuffer>)
      .setBuffer(buffer);
  const primitive = document
    .createPrimitive()
    .setAttribute('POSITION', accessor('VEC3', mesh.positions))
    .setIndices(accessor('SCALAR', mesh.indices));
  if (mesh.uvs) {
    primitive.setAttribute('TEXCOORD_0', accessor('VEC2', mesh.uvs));
    if (mesh.normals) primitive.setAttribute('NORMAL', accessor('VEC3', mesh.normals));
    document
      .createExtension(EXTMeshoptCompression)
      .setRequired(true)
      .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  }
  const node = document.createNode(name).setMesh(document.createMesh(name).addPrimitive(primitive));
  document.createScene(name).addChild(node);
  if (mesh.uvs) {
    await document.transform(reorder({ encoder: MeshoptEncoder }), quantize());
  }
  return document;
}
