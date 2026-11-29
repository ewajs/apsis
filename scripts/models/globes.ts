/**
 * Builds every natural body's AR copy (step 9.3, docs/guides/ar.md): `npm run globes`.
 *
 * Each one is 1 m along its longest side and stands on the floor, like a spacecraft's
 * 1 m copy: a planet or a moon as a globe with its map (1024 px, enough at arm's length),
 * Saturn with its rings and leaning as it does on its orbit, an irregular body with its
 * real shape (simplified to `AR_TRIANGLES`), a body with no map in its plain colour, the
 * Sun glowing. Writes `public/models/ar/<id>-1m.glb` and `.usdz` (the USDZ as
 * `ar-variants.ts` makes them) and `public/models/ar/bodies.json`, each body's real
 * longest dimension, for the card's scale.
 *
 *   npm run globes                 every body
 *   npm run globes -- --id saturn  one
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, simplify, weld } from '@gltf-transform/functions';
import { chromium } from '@playwright/test';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import { format, resolveConfig } from 'prettier';
import { arFile, parseBodyArIndex, type BodyArIndex } from '../../src/core/ar.ts';
import { COLORS, RING_TEXTURES, TEXTURES } from '../../src/core/looks.ts';
import { parseShapeIndex } from '../../src/core/shapes.ts';
import { readObjects } from '../data/objects.ts';
import { convertToUsdz, toBinaryUsd } from './ar-variants.ts';

const AR_DIR = 'public/models/ar';
const INDEX = `${AR_DIR}/bodies.json`;
const CACHE = '.cache/globes';
const ORIGIN = 'http://globes.local';
/** An irregular body's AR copy at most this many triangles: a few MB, sharp in a room. */
const AR_TRIANGLES = 40_000;
/** The map's width in the AR copy, px. */
const MAP_PX = 1024;
/** How far Saturn leans on its orbit (NASA's Saturn fact sheet), so its rings show. */
const LEANS_DEG: Readonly<Record<string, number>> = { saturn: 26.73 };

const { values } = parseArgs({ options: { id: { type: 'string' } } });
const bodies = readObjects().filter(
  (object) => object.kind !== 'spacecraft' && (!values.id || object.id === values.id),
);
if (bodies.length === 0) throw new Error(`No body "${values.id}"`);
const shapes = new Set(
  parseShapeIndex(JSON.parse(readFileSync('public/models/bodies/index.json', 'utf8'))).shapes.map(
    (shape) => shape.id,
  ),
);
mkdirSync(CACHE, { recursive: true });

/** What the page builds for one body. */
type Spec = {
  id: string;
  shape?: string;
  map?: string;
  color?: string;
  glows: boolean;
  rings?: { inner: number; outer: number; map: string };
  leansDeg: number;
};

const specs: Spec[] = [];
for (const body of bodies) {
  if (body.kind === 'spacecraft') continue;
  const rings = body.kind === 'planet' ? body.rings : undefined;
  const ringMap = RING_TEXTURES[body.id];
  specs.push({
    id: body.id,
    ...(shapes.has(body.id) && { shape: await plainShape(body.id) }),
    ...(TEXTURES[body.id] && { map: TEXTURES[body.id] }),
    ...(COLORS[body.id] && { color: COLORS[body.id] }),
    glows: body.kind === 'star',
    ...(rings &&
      ringMap && {
        rings: {
          inner: rings.innerKm / body.size.radiusKm,
          outer: rings.outerKm / body.size.radiusKm,
          map: ringMap,
        },
      }),
    leansDeg: LEANS_DEG[body.id] ?? 0,
  });
}

const previous: BodyArIndex = existsSync(INDEX)
  ? parseBodyArIndex(JSON.parse(readFileSync(INDEX, 'utf8')))
  : { version: 1, bodies: [] };
const lengths = new Map(previous.bodies.map((entry) => [entry.id, entry.lengthM]));
const browser = await chromium.launch();
try {
  const tab = await browser.newPage();
  await tab.route(`${ORIGIN}/**`, async (route) => {
    const path = decodeURIComponent(new URL(route.request().url()).pathname);
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: page() });
    if (path.startsWith('/save/')) {
      writeFileSync(`${AR_DIR}/${path.slice('/save/'.length)}`, route.request().postDataBuffer()!);
      return route.fulfill({ status: 204 });
    }
    const [, root, ...rest] = path.split('/');
    const dirs: Record<string, string> = {
      three: 'node_modules/three',
      textures: 'public/textures',
      shapes: CACHE,
    };
    const file = `${dirs[root!]}/${rest.join('/')}`;
    return route.fulfill({
      body: readFileSync(file),
      contentType: file.endsWith('.js') ? 'text/javascript' : 'application/octet-stream',
    });
  });
  await tab.goto(`${ORIGIN}/`);
  for (const spec of specs) {
    // The longest side in body radii (2 for a sphere), as built before scaling to 1 m.
    const radii = await tab.evaluate(
      ({ spec, px }) =>
        (globalThis as unknown as { build: (s: unknown, px: number) => Promise<number> }).build(
          spec,
          px,
        ),
      { spec, px: MAP_PX },
    );
    const body = bodies.find((entry) => entry.id === spec.id)!;
    if (body.kind === 'spacecraft') continue;
    lengths.set(spec.id, Math.round(radii * body.size.radiusKm * 1000));
    console.log(`  ${spec.id.padEnd(16)} ${(radii / 2).toFixed(2)} × its diameter`);
  }
} finally {
  await browser.close();
}
const glbs = specs.map((spec) => arFile(spec.id, 'room', 'glb'));
await convertToUsdz(glbs);
toBinaryUsd(glbs.map((glb) => `${AR_DIR}/${glb.replace(/\.glb$/, '.usdz')}`));

const order: string[] = readObjects().map((object) => object.id);
const index: BodyArIndex = {
  version: 1,
  bodies: [...lengths]
    .map(([id, lengthM]) => ({ id, lengthM }))
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)),
};
writeFileSync(
  INDEX,
  await format(JSON.stringify(parseBodyArIndex(index), null, 2), {
    ...(await resolveConfig(INDEX)),
    parser: 'json',
  }),
);
console.log(`AR copies of ${specs.length} bod(ies) in ${AR_DIR}/, sizes in ${INDEX}`);

/**
 * An irregular body's shape as plain glTF, simplified for AR: Scene Viewer and the USDZ
 * exporter want no compression. Written to the cache; returns its name there.
 */
async function plainShape(id: string): Promise<string> {
  await MeshoptDecoder.ready;
  await MeshoptSimplifier.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const document = await io.read(`public/models/bodies/${id}.glb`);
  await document.transform(dequantize(), weld());
  const triangles = document
    .getRoot()
    .listMeshes()
    .flatMap((mesh) => mesh.listPrimitives())
    .reduce((n, primitive) => n + (primitive.getIndices()?.getCount() ?? 0) / 3, 0);
  if (triangles > AR_TRIANGLES) {
    await document.transform(
      simplify({ simplifier: MeshoptSimplifier, ratio: AR_TRIANGLES / triangles, error: 0.01 }),
    );
  }
  for (const extension of document.getRoot().listExtensionsUsed()) extension.dispose();
  const file = `${id}.glb`;
  writeFileSync(`${CACHE}/${file}`, await new NodeIO().writeBinary(document));
  return file;
}

/**
 * The headless page: three.js builds the body as the scene draws it (a `SphereGeometry`
 * takes an equirectangular map with north along +y; the shapes are made in that frame),
 * scales it to 1 m along its longest side, stands it on the floor and saves it as GLB.
 * `build` returns that longest side in body radii.
 */
function page(): string {
  return `<!doctype html>
<script type="importmap">
  { "imports": { "three": "/three/build/three.module.js", "three/addons/": "/three/examples/jsm/" } }
</script>
<script type="module">
  import * as THREE from 'three';
  import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
  import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

  async function map(file, px) {
    const image = await new THREE.ImageLoader().loadAsync('/textures/' + file);
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(px, image.width);
    canvas.height = Math.round((canvas.width * image.height) / image.width);
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    // A planet's map as JPEG; a ring's needs its transparency, PNG.
    texture.userData.mimeType = file.endsWith('.png') ? 'image/png' : 'image/jpeg';
    return texture;
  }

  window.build = async (spec, px) => {
    // A shape keeps its nodes' transforms: they hold its size in body radii.
    const shape = spec.shape && (await new GLTFLoader().loadAsync('/shapes/' + spec.shape)).scene;
    const material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
    if (spec.map) material.map = await map(spec.map, px);
    else if (spec.color) material.color = new THREE.Color(spec.color);
    if (spec.glows) {
      material.emissiveMap = material.map;
      material.emissive = new THREE.Color(0xffffff);
    }
    const body = new THREE.Group();
    if (shape) {
      shape.traverse((node) => { if (node.isMesh) node.material = material; });
      body.add(shape);
    } else body.add(new THREE.Mesh(new THREE.SphereGeometry(1, 96, 48), material));
    if (spec.rings) {
      const { inner, outer } = spec.rings;
      const ring = new THREE.RingGeometry(inner, outer, 128, 1);
      const position = ring.getAttribute('position');
      const uv = ring.getAttribute('uv');
      for (let i = 0; i < position.count; i++) {
        const r = Math.hypot(position.getX(i), position.getY(i));
        uv.setXY(i, (r - inner) / (outer - inner), 0.5);
      }
      ring.rotateX(-Math.PI / 2);
      const ringMaterial = new THREE.MeshStandardMaterial({
        roughness: 1, metalness: 0, transparent: true, side: THREE.DoubleSide,
        map: await map(spec.rings.map, px),
      });
      body.add(new THREE.Mesh(ring, ringMaterial));
    }
    body.rotation.z = THREE.MathUtils.degToRad(spec.leansDeg);
    const root = new THREE.Group();
    root.add(body);
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root, true);
    const size = box.getSize(new THREE.Vector3());
    const longest = Math.max(size.x, size.y, size.z);
    const scale = 1 / longest;
    const centre = box.getCenter(new THREE.Vector3());
    root.scale.setScalar(scale);
    root.position.set(-centre.x * scale, -box.min.y * scale, -centre.z * scale);
    const scene = new THREE.Scene();
    scene.add(root);
    const glb = await new GLTFExporter().parseAsync(scene, { binary: true });
    const answer = await fetch('/save/' + spec.id + '-1m.glb', { method: 'POST', body: glb });
    if (!answer.ok) throw new Error(spec.id + ': not saved');
    return longest;
  };
</script>`;
}
