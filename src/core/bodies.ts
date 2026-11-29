/** Physical facts about the bodies Apsis draws. */

/**
 * Mean radii in km of the moons and small bodies (NASA fact sheets), until they move
 * onto the objects (step 9.5); the Sun's and the planets' are in `data/objects/`.
 */
export const RADIUS_KM: Readonly<Record<string, number>> = {
  // Moons.
  moon: 1_737.4,
  io: 1_821.6,
  europa: 1_560.8,
  ganymede: 2_634.1,
  callisto: 2_410.3,
  enceladus: 252.1,
  titan: 2_574.7,
  phobos: 11.08,
  deimos: 6.27,
  triton: 1_353.4,
  charon: 606,
  mimas: 198.2,
  tethys: 531.0,
  dione: 561.4,
  rhea: 763.5,
  hyperion: 135,
  iapetus: 734.3,
  phoebe: 106.5,
  amalthea: 83.5,
  miranda: 235.8,
  ariel: 578.9,
  umbriel: 584.7,
  titania: 788.9,
  oberon: 761.4,
  proteus: 210,
  nix: 19,
  hydra: 19,
  // Small bodies (mean radii; Arrokoth and 67P are far from round).
  pluto: 1_188.3,
  ceres: 469.7,
  vesta: 262.7,
  'psyche-asteroid': 111,
  didymos: 0.39,
  bennu: 0.245,
  ryugu: 0.448,
  apophis: 0.17,
  'comet-67p': 1.65,
  arrokoth: 9,
};
