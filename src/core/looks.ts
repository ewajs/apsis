/**
 * How bodies look where no generated index says so: their texture maps, their rings' and,
 * for the moons and small bodies without a map, a plain colour (ADR 0020 joins them to the
 * objects by id). Plain data, so `npm run coverage` can read it too.
 */

/** Texture files (public/textures, credited in CREDITS.md), by body id. */
export const TEXTURES: Readonly<Record<string, string>> = {
  sun: '2k_sun.jpg',
  mercury: '2k_mercury.jpg',
  venus: '2k_venus_atmosphere.jpg',
  earth: '2k_earth_daymap.jpg',
  mars: '2k_mars.jpg',
  jupiter: '2k_jupiter.jpg',
  saturn: '2k_saturn.jpg',
  uranus: '2k_uranus.jpg',
  neptune: '2k_neptune.jpg',
  // Moons: loaded only when a close-up shows them (never precached).
  moon: 'bodies/2k_moon.jpg',
  io: 'bodies/2k_io.jpg',
  europa: 'bodies/2k_europa.jpg',
  ganymede: 'bodies/2k_ganymede.jpg',
  callisto: 'bodies/2k_callisto.jpg',
  enceladus: 'bodies/2k_enceladus.jpg',
  titan: 'bodies/2k_titan.jpg',
  phobos: 'bodies/2k_phobos.jpg',
  deimos: 'bodies/2k_deimos.jpg',
  triton: 'bodies/2k_triton.jpg',
  charon: 'bodies/2k_charon.jpg',
  mimas: 'bodies/2k_mimas.jpg',
  tethys: 'bodies/2k_tethys.jpg',
  dione: 'bodies/2k_dione.jpg',
  rhea: 'bodies/2k_rhea.jpg',
  iapetus: 'bodies/2k_iapetus.jpg',
  miranda: 'bodies/2k_miranda.jpg',
  ariel: 'bodies/2k_ariel.jpg',
  umbriel: 'bodies/2k_umbriel.jpg',
  titania: 'bodies/2k_titania.jpg',
  oberon: 'bodies/2k_oberon.jpg',
  pluto: 'bodies/2k_pluto.jpg',
  ceres: 'bodies/2k_ceres.jpg',
  vesta: 'bodies/2k_vesta.jpg',
  bennu: 'bodies/2k_bennu.jpg',
};
/** Rings' textures (with transparency), by planet id. */
export const RING_TEXTURES: Readonly<Record<string, string>> = {
  saturn: '2k_saturn_ring_alpha.png',
};
/** Moons and small bodies without a map: a rock colour each. */
export const COLORS: Readonly<Record<string, string>> = {
  hyperion: '#a39684',
  phoebe: '#3f3c39',
  amalthea: '#8c5a46',
  proteus: '#4b4946',
  nix: '#bdbab4',
  hydra: '#c6c3be',
  'psyche-asteroid': '#8d877d',
  didymos: '#77716b',
  // Ryugu is among the darkest asteroids known; Apophis is a paler stony one.
  ryugu: '#4b4743',
  apophis: '#8a8177',
  'comet-67p': '#56524d',
  arrokoth: '#a0675c',
};
