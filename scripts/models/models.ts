/**
 * Builds the spacecraft models (ADR 0013, docs/guides/models.md): `npm run models`.
 *
 * Reads `data/models.yaml`; for each spacecraft, takes a free model from its source
 * (downloaded once into `.cache/models/`) or builds our own in Blender
 * (`scripts/models/blender/<id>.py`); brings it into the shared body frame (metres, centred,
 * +Z along the high-gain antenna, +Y along the solar arrays) at its real size;
 * compresses it; and writes `public/models/<id>.glb` and `public/models/index.json`, with
 * the AR files beside each AR copy (`ar-variants.ts`).
 *
 *   npm run models                 every model
 *   npm run models -- --id juno    one
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { Material, NodeIO, getBounds, type Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import {
  cloneDocument,
  dedup,
  prune,
  quantize,
  reorder,
  simplify,
  textureCompress,
  weld,
} from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import {
  BufferAttribute,
  BufferGeometry,
  Euler,
  Group,
  Matrix4,
  Mesh as ThreeMesh,
  Quaternion,
  Vector3,
} from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { format, resolveConfig } from 'prettier';
import { parse } from 'yaml';
import { parseModelIndex, type ModelEntry, type PartLabel } from '../../src/core/models.ts';
import { materials } from './materials.ts';
import { writeArVariants } from './ar-variants.ts';
import { parseObj } from './shape-uv.ts';
import { threeToDocument } from './three-to-gltf.ts';

/** One line of `data/models.yaml`. */
type Recipe = {
  id: string;
  /** Real largest dimension, in metres: the model is scaled to it. */
  lengthM: number;
  credit: string;
  licence: string;
  /** The page it comes from (shown in the credits). */
  page?: string;
  /** A direct download of a GLB or glTF file. */
  url?: string;
  /**
   * For a downloaded model: only the triangles wholly inside this box (file units and
   * axes) are kept, to leave out what would dwarf the spacecraft (Ulysses's 72 m wire
   * antenna).
   */
  keep?: Box;
  /** Turns, in degrees about x, then y, then z, that bring it into the body frame. */
  rotate?: [number, number, number];
  /**
   * Our own, built in Blender by `scripts/models/blender/<id>.py`, run headless: it
   * writes a GLB in the body frame, which the rest of the pipeline takes as it would a
   * download.
   */
  blender?: boolean;
  /**
   * A model in pieces, as ESA's SPICE kernels give it (one OBJ per part, no materials):
   * each part downloaded, clipped to `keep` if given (file units), placed (`at`, file
   * units; `turn`, degrees about x, y, z) and given one of our materials.
   */
  parts?: {
    url: string;
    material: keyof typeof materials;
    at?: [number, number, number];
    turn?: [number, number, number];
    keep?: Box;
  }[];
  /**
   * Source materials (by name) to replace with ours from `materials.ts`, where a model
   * comes with placeholder colours: `{ 'bus:black': black }`.
   */
  materials?: Record<string, keyof typeof materials>;
  /** What its +Z faces in flight (`ModelEntry.pointing`); Earth when absent. */
  pointing?: 'earth' | 'sun';
  /**
   * For a heavy source: keep about this fraction of its triangles (Meshopt's simplifier,
   * which keeps the silhouette and the seams).
   */
  simplify?: number;
  /**
   * How far, as a fraction of each part's size, the simplifier may move the surface
   * (0.0005 when absent): looser for a source whose seams keep it from simplifying.
   */
  simplifyError?: number;
  /**
   * Which way is up in AR: `-z` for one whose +Z faces Earth from below (a satellite's
   * nadir side, a telescope's aft end), so it doesn't stand on its head. `+z` when absent.
   */
  arUp?: '+z' | '-z';
  /**
   * The parts named in close-up (step 11.2): each a part and the point its label is pinned
   * to, in the built model's body frame (metres, centred, after `rotate`). Read them off
   * the preview (`preview.html` draws them); twins share theirs with a YAML alias.
   */
  labels?: PartLabel[];
};

/** A box, `min` to `max` corners. */
type Box = { min: [number, number, number]; max: [number, number, number] };

/** The size a model should stay under, in bytes (ADR 0013). */
const BUDGET_BYTES = 5e6;
/** How far the simplifier may move a surface, as a fraction of the part's size. */
const SIMPLIFY_ERROR = 0.0005;
/** How sharp an edge must be, in degrees, to keep it sharp in a part's shading. */
const CREASE_DEG = 30;
/** Textures are recompressed to WebP, at most this many pixels on a side. */
const TEXTURE_MAX_PX = 2048;
/** For AR, smaller textures: phones' AR viewers load the file whole. */
const AR_TEXTURE_MAX_PX = 1024;
/** The AR copy should stay under this, in bytes; heavier ones are simplified further. */
const AR_BUDGET_BYTES = 5e6;

const OUT = 'public/models';
/** The AR copies (ADR 0014): plain GLB, standing up, for the phones' own AR viewers. */
const AR_OUT = `${OUT}/ar`;
const CACHE = '.cache/models';

const { values } = parseArgs({ options: { id: { type: 'string' } } });
const recipes = parse(readFileSync('data/models.yaml', 'utf8')) as Recipe[];
// Several NASA files arrive Draco-compressed: decoded on reading, re-encoded as Meshopt.
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder,
  'draco3d.decoder': await draco3d.createDecoderModule(),
});
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
mkdirSync(AR_OUT, { recursive: true });
mkdirSync(CACHE, { recursive: true });

const indexPath = `${OUT}/index.json`;
const previous = existsSync(indexPath)
  ? parseModelIndex(JSON.parse(readFileSync(indexPath, 'utf8'))).models
  : [];
const entries = new Map(previous.map((entry) => [entry.id, entry]));
/** What this run built, waiting for its AR files and sizes. */
const built = new Map<string, Omit<ModelEntry, 'dimensionsM'>>();

for (const recipe of recipes) {
  if (values.id && recipe.id !== values.id) continue;
  const document = await load(recipe);
  await toBodyFrame(document, recipe);
  const ar = cloneDocument(document);
  await compressForApp(document);
  await standForAr(ar, recipe.arUp ?? '+z');
  // Plain glTF is big: a heavy model keeps fewer triangles in AR, then smaller
  // textures, until it fits.
  const arSize = async () => (await io.writeBinary(ar)).byteLength;
  if ((await arSize()) > AR_BUDGET_BYTES) {
    // A phone's AR view forgives more than a close-up: up to 2% of the size off.
    await ar.transform(
      weld(),
      simplify({ simplifier: MeshoptSimplifier, ratio: 0.25, error: 0.02 }),
    );
    // Simplifying can pull in the extremes a little: back on the floor, centred.
    placeOnFloor(ar);
  }
  if ((await arSize()) > AR_BUDGET_BYTES) await arTextures(ar, AR_TEXTURE_MAX_PX / 2);
  const file = `${recipe.id}.glb`;
  const bytes = await io.writeBinary(document);
  writeFileSync(`${OUT}/${file}`, bytes);
  const arBytes = await io.writeBinary(ar);
  writeFileSync(`${AR_OUT}/${file}`, arBytes);
  const entry: Omit<ModelEntry, 'dimensionsM'> = {
    id: recipe.id,
    file,
    lengthM: recipe.lengthM,
    credit: recipe.credit,
    licence: recipe.licence,
    ours: recipe.blender === true,
    ...(recipe.page && { source: recipe.page }),
    ...(recipe.pointing && { pointing: recipe.pointing }),
    ...(recipe.labels && { labels: recipe.labels }),
  };
  built.set(recipe.id, entry);
  const over = bytes.byteLength > BUDGET_BYTES ? '  over the 5 MB budget' : '';
  const mb = (n: number) => `${(n / 1e6).toFixed(2)} MB`;
  console.log(
    `  ${recipe.id.padEnd(20)} ${mb(bytes.byteLength)}${over}, AR ${mb(arBytes.byteLength)}`,
  );
}

const dimensions = await writeArVariants([...built.keys()]);
for (const [id, entry] of built) entries.set(id, { ...entry, dimensionsM: dimensions.get(id)! });

const order = recipes.map((recipe) => recipe.id);
const index = {
  version: 1 as const,
  models: [...entries.values()].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)),
};
// In Prettier's shape, as the check wants it.
writeFileSync(
  indexPath,
  await format(JSON.stringify(parseModelIndex(index), null, 2), {
    ...(await resolveConfig(indexPath)),
    parser: 'json',
  }),
);
console.log(`Wrote ${index.models.length} model(s) to ${OUT}/`);

/** The model as found: downloaded (once), built in Blender, or put together from parts. */
async function load(recipe: Recipe): Promise<Document> {
  if (recipe.blender) {
    const out = `${CACHE}/${recipe.id}-blender.glb`;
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
    return io.read(out);
  }
  if (recipe.parts) return threeToDocument(await fromParts(recipe.id, recipe.parts));
  if (!recipe.url) throw new Error(`${recipe.id}: needs a url, parts, or blender: true`);
  const cached = `${CACHE}/${recipe.id}.glb`;
  if (!existsSync(cached)) {
    const response = await fetch(recipe.url);
    if (!response.ok) throw new Error(`${recipe.id}: ${response.status} for ${recipe.url}`);
    writeFileSync(cached, new Uint8Array(await response.arrayBuffer()));
  }
  const document = await io.read(cached);
  if (recipe.keep) clipDocument(document, recipe.keep);
  return document;
}

/** Leaves out every triangle of the document not wholly inside the box (`Recipe.keep`). */
function clipDocument(document: Document, keep: Box): void {
  const buffer = document.getRoot().listBuffers()[0]!;
  for (const node of document.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const world = new Matrix4().fromArray(node.getWorldMatrix());
    for (const primitive of mesh.listPrimitives()) {
      const position = primitive.getAttribute('POSITION')!;
      const points = new Float32Array(position.getCount() * 3);
      const point = new Vector3();
      for (let i = 0; i < position.getCount(); i++) {
        point
          .fromArray(position.getElement(i, []))
          .applyMatrix4(world)
          .toArray(points, 3 * i);
      }
      const indices = primitive.getIndices()?.getArray();
      const all = indices
        ? Uint32Array.from(indices)
        : Uint32Array.from({ length: position.getCount() }, (_, i) => i);
      const kept = clip(points, all, keep);
      primitive.setIndices(
        document.createAccessor().setType('SCALAR').setArray(kept).setBuffer(buffer),
      );
    }
  }
}

/**
 * A model put together from OBJ parts (`Recipe.parts`), each downloaded once, in our
 * materials. Edges sharper than `CREASE_DEG` stay sharp, the rest shade smooth: boxes
 * crisp, dishes round.
 */
async function fromParts(id: string, parts: NonNullable<Recipe['parts']>): Promise<Group> {
  const group = new Group();
  group.name = id;
  for (const [i, part] of parts.entries()) {
    const cached = `${CACHE}/${id}-${i}.obj`;
    if (!existsSync(cached)) {
      const response = await fetch(part.url);
      if (!response.ok) throw new Error(`${id}: ${response.status} for ${part.url}`);
      writeFileSync(cached, await response.text());
    }
    const mesh = parseObj(readFileSync(cached, 'utf8'));
    const indices = part.keep ? clip(mesh.positions, mesh.indices, part.keep) : mesh.indices;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(mesh.positions, 3));
    geometry.setIndex(new BufferAttribute(indices, 1));
    const piece = new ThreeMesh(
      toCreasedNormals(geometry, (CREASE_DEG * Math.PI) / 180),
      materials[part.material],
    );
    piece.name = `${id}-${i}`;
    piece.position.fromArray(part.at ?? [0, 0, 0]);
    const [x, y, z] = (part.turn ?? [0, 0, 0]).map((deg) => (deg * Math.PI) / 180);
    piece.rotation.set(x!, y!, z!);
    group.add(piece);
  }
  return group;
}

/** The triangles whose corners all lie in the box (a part's stray long booms left out). */
function clip(
  positions: Float32Array,
  indices: Uint32Array,
  { min, max }: Box,
): Uint32Array<ArrayBuffer> {
  const inside = (v: number) =>
    [0, 1, 2].every((k) => positions[3 * v + k]! >= min[k]! && positions[3 * v + k]! <= max[k]!);
  const kept: number[] = [];
  for (let t = 0; t < indices.length; t += 3) {
    const corners = [indices[t]!, indices[t + 1]!, indices[t + 2]!];
    if (corners.every(inside)) kept.push(...corners);
  }
  return new Uint32Array(kept);
}

/**
 * Brings a model into the body frame at its real size, with our materials where asked,
 * duplicate data merged, unused data dropped and, if asked, simplified.
 */
async function toBodyFrame(document: Document, recipe: Recipe): Promise<void> {
  const root = document.getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  if (!scene) throw new Error(`${recipe.id}: the file has no scene`);
  // Everything under one node turned into the body frame, under one that centres and
  // scales: rotation first, so the size is measured along the body frame's axes.
  const turn = document.createNode('body-frame');
  const [x, y, z] = (recipe.rotate ?? [0, 0, 0]).map((deg) => (deg * Math.PI) / 180);
  const quaternion = new Quaternion().setFromEuler(new Euler(x, y, z, 'XYZ'));
  turn.setRotation(quaternion.toArray() as [number, number, number, number]);
  for (const child of scene.listChildren()) {
    scene.removeChild(child);
    turn.addChild(child);
  }
  const place = document.createNode(recipe.id).addChild(turn);
  scene.addChild(place);
  const { min, max } = getBounds(scene);
  const size = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  const k = recipe.lengthM / size;
  place
    .setScale([k, k, k])
    .setTranslation([
      (-k * (min[0] + max[0])) / 2,
      (-k * (min[1] + max[1])) / 2,
      (-k * (min[2] + max[2])) / 2,
    ]);
  for (const material of root.listMaterials()) {
    const ours = recipe.materials?.[material.getName()];
    if (!ours) continue;
    const { color, metalness, roughness } = materials[ours];
    material
      .setBaseColorFactor([color.r, color.g, color.b, 1])
      .setBaseColorTexture(null)
      .setMetallicFactor(metalness)
      .setRoughnessFactor(roughness);
  }
  for (const extension of root.listExtensionsUsed()) {
    if (extension.extensionName === 'KHR_draco_mesh_compression') extension.dispose();
  }
  await document.transform(
    dedup(),
    prune(),
    weld(),
    ...(recipe.simplify
      ? [
          simplify({
            simplifier: MeshoptSimplifier,
            ratio: recipe.simplify,
            error: recipe.simplifyError ?? SIMPLIFY_ERROR,
          }),
        ]
      : []),
  );
}

/** The app's copy: WebP textures, vertices quantised and Meshopt-encoded. */
async function compressForApp(document: Document): Promise<void> {
  document
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await document.transform(
    textureCompress({
      encoder: sharp,
      targetFormat: 'webp',
      resize: [TEXTURE_MAX_PX, TEXTURE_MAX_PX],
    }),
    reorder({ encoder: MeshoptEncoder }),
    quantize(),
  );
}

/**
 * The AR copy (ADR 0014): plain glTF, which every AR viewer reads (no Meshopt, no
 * quantisation, textures in their own format, at most 1024 px), stood up the way the
 * viewers place a model on the floor: the antenna (+Z) up (or `up`), its lowest point at floor
 * level and centred over it.
 */
async function standForAr(document: Document, up: '+z' | '-z'): Promise<void> {
  const scene = document.getRoot().listScenes()[0]!;
  const stand = document.createNode('stand');
  // −90° about x: +Z (the antenna) to +Y (up); +90°, −Z up.
  const half = up === '+z' ? -Math.SQRT1_2 : Math.SQRT1_2;
  stand.setRotation([half, 0, 0, Math.SQRT1_2]);
  for (const child of scene.listChildren()) {
    scene.removeChild(child);
    stand.addChild(child);
  }
  const floor = document.createNode('floor').addChild(stand);
  scene.addChild(floor);
  placeOnFloor(document);
  await arTextures(document, AR_TEXTURE_MAX_PX);
}

/** Moves the AR copy (its `floor` node) so its lowest point is at 0, centred over it. */
function placeOnFloor(document: Document): void {
  const scene = document.getRoot().listScenes()[0]!;
  const floor = scene.listChildren()[0]!;
  const [x, y, z] = floor.getTranslation();
  const { min, max } = getBounds(scene);
  floor.setTranslation([x - (min[0] + max[0]) / 2, y - min[1], z - (min[2] + max[2]) / 2]);
}

/**
 * The AR copy's textures: at most `px` on a side, as JPEG (a tenth of PNG's size) unless
 * their material is see-through.
 */
async function arTextures(document: Document, px: number): Promise<void> {
  for (const texture of document.getRoot().listTextures()) {
    const image = texture.getImage();
    if (!image) continue;
    const seeThrough = texture
      .listParents()
      .some((parent) => parent instanceof Material && parent.getAlphaMode() !== 'OPAQUE');
    const resized = sharp(image).resize(px, px, {
      fit: 'inside',
      withoutEnlargement: true,
    });
    const bytes = seeThrough
      ? await resized.png().toBuffer()
      : await resized.jpeg({ quality: 82 }).toBuffer();
    texture.setImage(new Uint8Array(bytes)).setMimeType(seeThrough ? 'image/png' : 'image/jpeg');
  }
}
