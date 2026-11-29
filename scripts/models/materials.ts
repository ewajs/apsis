/**
 * The materials the pipeline gives models that come without usable ones (ADR 0013,
 * docs/guides/models.md): ESA's SPICE shapes, which have none, and sources with
 * placeholder colours (`materials` in `data/models.yaml`). Physically based (metalness,
 * roughness), tuned for one hard light, the Sun.
 */
import * as THREE from 'three';

/** The materials, by the name `data/models.yaml` uses. */
export const materials = {
  /** Gold insulation blanket (aluminised Kapton). */
  gold: new THREE.MeshStandardMaterial({
    name: 'blanket-gold',
    color: 0xc9973c,
    metalness: 1,
    roughness: 0.38,
  }),
  /** Silver insulation blanket. */
  silver: new THREE.MeshStandardMaterial({
    name: 'blanket-silver',
    color: 0xc7c9cc,
    metalness: 1,
    roughness: 0.32,
  }),
  /**
   * White high-temperature blanket (a ceramic-fabric outer layer), for spacecraft that
   * fly close to the Sun.
   */
  ceramic: new THREE.MeshStandardMaterial({
    name: 'blanket-ceramic',
    color: 0xd6d1c6,
    roughness: 0.85,
  }),
  /** Black blanket, seams and radiators' dark faces. */
  black: new THREE.MeshStandardMaterial({ name: 'black', color: 0x16171a, roughness: 0.55 }),
  /** White paint: dishes, radiators. */
  white: new THREE.MeshStandardMaterial({ name: 'white', color: 0xe9e8e3, roughness: 0.5 }),
  /** Bare aluminium: struts, frames, booms. */
  aluminium: new THREE.MeshStandardMaterial({
    name: 'aluminium',
    color: 0xa7abb0,
    metalness: 0.9,
    roughness: 0.35,
  }),
  /** Solar cells: deep blue glass over silicon. */
  cells: new THREE.MeshStandardMaterial({
    name: 'solar-cells',
    color: 0x14234a,
    metalness: 0.55,
    roughness: 0.22,
  }),
  /** Optical solar reflectors: the mirror tiles that shed heat between the cells. */
  mirror: new THREE.MeshStandardMaterial({
    name: 'mirror',
    color: 0xdde1e6,
    metalness: 1,
    roughness: 0.08,
  }),
  /** The back of a solar panel. */
  panelBack: new THREE.MeshStandardMaterial({
    name: 'panel-back',
    color: 0x3b3d40,
    roughness: 0.6,
  }),
  /** Engine bells: dark, heat-tinted metal. */
  engine: new THREE.MeshStandardMaterial({
    name: 'engine',
    color: 0x5a524a,
    metalness: 0.85,
    roughness: 0.45,
  }),
} as const;
