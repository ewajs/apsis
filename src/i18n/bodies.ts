/**
 * The names of the moons and small bodies in the current language, until they move onto
 * the objects (step 9.5); the Sun's and the planets' come from `data/objects/` already.
 */
import { msg } from '@lit/localize';

/**
 * A moon's or a small body's name, in the language showing now; any other id comes back
 * as it is.
 */
export function bodyName(id: string): string {
  const names: Record<string, () => string> = {
    moon: () => msg('Luna', { id: 'moon-moon' }),
    io: () => msg('Ío', { id: 'moon-io' }),
    europa: () => msg('Europa', { id: 'moon-europa' }),
    ganymede: () => msg('Ganimedes', { id: 'moon-ganymede' }),
    callisto: () => msg('Calisto', { id: 'moon-callisto' }),
    enceladus: () => msg('Encélado', { id: 'moon-enceladus' }),
    titan: () => msg('Titán', { id: 'moon-titan' }),
    phobos: () => msg('Fobos', { id: 'moon-phobos' }),
    deimos: () => msg('Deimos', { id: 'moon-deimos' }),
    triton: () => msg('Tritón', { id: 'moon-triton' }),
    charon: () => msg('Caronte', { id: 'moon-charon' }),
    mimas: () => msg('Mimas', { id: 'moon-mimas' }),
    tethys: () => msg('Tetis', { id: 'moon-tethys' }),
    dione: () => msg('Dione', { id: 'moon-dione' }),
    rhea: () => msg('Rea', { id: 'moon-rhea' }),
    hyperion: () => msg('Hiperión', { id: 'moon-hyperion' }),
    iapetus: () => msg('Jápeto', { id: 'moon-iapetus' }),
    phoebe: () => msg('Febe', { id: 'moon-phoebe' }),
    amalthea: () => msg('Amaltea', { id: 'moon-amalthea' }),
    miranda: () => msg('Miranda', { id: 'moon-miranda' }),
    ariel: () => msg('Ariel', { id: 'moon-ariel' }),
    umbriel: () => msg('Umbriel', { id: 'moon-umbriel' }),
    titania: () => msg('Titania', { id: 'moon-titania' }),
    oberon: () => msg('Oberón', { id: 'moon-oberon' }),
    proteus: () => msg('Proteo', { id: 'moon-proteus' }),
    nix: () => msg('Nix', { id: 'moon-nix' }),
    hydra: () => msg('Hidra', { id: 'moon-hydra' }),
    pluto: () => msg('Plutón', { id: 'small-pluto' }),
    ceres: () => msg('Ceres', { id: 'small-ceres' }),
    vesta: () => msg('Vesta', { id: 'small-vesta' }),
    'psyche-asteroid': () => msg('Psyche (asteroide)', { id: 'small-psyche' }),
    didymos: () => msg('Dídimo', { id: 'small-didymos' }),
    bennu: () => msg('Bennu', { id: 'small-bennu' }),
    ryugu: () => msg('Ryugu', { id: 'small-ryugu' }),
    apophis: () => msg('Apofis', { id: 'small-apophis' }),
    'comet-67p': () => msg('67P/Churiumov-Guerasimenko', { id: 'small-67p' }),
    arrokoth: () => msg('Arrokoth', { id: 'small-arrokoth' }),
  };
  return names[id]?.() ?? id;
}

/** What a small body is, in the language showing now: a dwarf planet, an asteroid… */
export function bodyType(id: string): string {
  const types: Record<string, () => string> = {
    pluto: () => msg('Planeta enano', { id: 'type-dwarf-planet' }),
    ceres: () => msg('Planeta enano', { id: 'type-dwarf-planet' }),
    vesta: () => msg('Asteroide', { id: 'type-asteroid' }),
    'psyche-asteroid': () => msg('Asteroide metálico', { id: 'type-metal-asteroid' }),
    didymos: () => msg('Asteroide cercano a la Tierra', { id: 'type-near-earth-asteroid' }),
    bennu: () => msg('Asteroide cercano a la Tierra', { id: 'type-near-earth-asteroid' }),
    ryugu: () => msg('Asteroide cercano a la Tierra', { id: 'type-near-earth-asteroid' }),
    apophis: () => msg('Asteroide cercano a la Tierra', { id: 'type-near-earth-asteroid' }),
    'comet-67p': () => msg('Cometa', { id: 'type-comet' }),
    arrokoth: () => msg('Objeto del cinturón de Kuiper', { id: 'type-kuiper-belt' }),
  };
  return types[id]?.() ?? '';
}
