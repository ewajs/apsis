/**
 * The irregular bodies' real shapes in the 3D view (docs/guides/close-ups.md): each loads
 * the first time its body is big enough on screen for its shape to show, and replaces
 * the sphere it's drawn with. A shape is in the sphere's own frame and size, with its
 * texture coordinates, so the body's map and turning carry over.
 */
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { ShapeEntry } from '../core/shapes.ts';

/** A shape, loaded or on its way. */
type Slot =
  { state: 'loading' } | { state: 'ready'; geometry: THREE.BufferGeometry } | { state: 'failed' };

/** The shapes the app has, and the ones loaded so far. */
export class BodyShapes {
  #base: string;
  #entries: Map<string, ShapeEntry>;
  #slots = new Map<string, Slot>();
  #loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  #onLoad: () => void;

  /**
   * @param base The bodies folder's URL, ending in `/`.
   * @param entries The shapes there are (`loadShapes`).
   * @param onLoad Called whenever a shape finishes loading (to redraw).
   */
  constructor(base: string, entries: readonly ShapeEntry[], onLoad: () => void) {
    this.#base = base;
    this.#entries = new Map(entries.map((entry) => [entry.id, entry]));
    this.#onLoad = onLoad;
  }

  /** Whether a body has a shape. */
  has(id: string): boolean {
    return this.#entries.has(id);
  }

  /** The shape's geometry, if it has loaded; asking starts the load. */
  geometry(id: string): THREE.BufferGeometry | undefined {
    const slot = this.#slots.get(id);
    if (slot) return slot.state === 'ready' ? slot.geometry : undefined;
    const entry = this.#entries.get(id);
    if (!entry) return undefined;
    this.#slots.set(id, { state: 'loading' });
    this.#loader.load(
      `${this.#base}${entry.file}`,
      (gltf) => {
        let mesh: THREE.Mesh | undefined;
        gltf.scene.updateMatrixWorld(true);
        gltf.scene.traverse((node) => {
          if (node instanceof THREE.Mesh) mesh ??= node;
        });
        if (!mesh) throw new Error(`${entry.file}: no mesh`);
        this.#slots.set(id, { state: 'ready', geometry: unquantised(mesh) });
        this.#onLoad();
      },
      undefined,
      (error) => {
        console.error(error);
        this.#slots.set(id, { state: 'failed' });
      },
    );
    return undefined;
  }
}

/**
 * The mesh's geometry in plain floats, with the transform its file keeps the
 * quantisation's scale in (KHR_mesh_quantization) applied: ready to stand in for the
 * unit sphere.
 */
function unquantised(mesh: THREE.Mesh): THREE.BufferGeometry {
  const source = mesh.geometry;
  const geometry = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv'] as const) {
    const attribute = source.getAttribute(name);
    if (!attribute) continue;
    const size = attribute.itemSize;
    const values = new Float32Array(attribute.count * size);
    const read = [attribute.getX, attribute.getY, attribute.getZ].slice(0, size);
    for (let i = 0; i < attribute.count; i++) {
      read.forEach((get, k) => (values[i * size + k] = get.call(attribute, i)));
    }
    geometry.setAttribute(name, new THREE.BufferAttribute(values, size));
  }
  geometry.setIndex(source.getIndex());
  geometry.applyMatrix4(mesh.matrixWorld);
  geometry.computeBoundingSphere();
  return geometry;
}
