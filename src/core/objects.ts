/**
 * Everything Apsis shows, as one model (ADR 0020, docs/guides/objects.md): the Sun, the
 * planets, moons, small bodies and spacecraft. Written by hand in `data/objects/*.yaml`
 * as `ObjectRecord`s, which refer to each other by id; checked by `parseObjects`, then
 * linked once at load by `linkCatalogue` into `SpaceObject`s, which refer to each other
 * directly (`io.around` is Jupiter, `jupiter.satellites` its moons). Pure.
 */
import { looseDateStart, type Localized, type LooseDate, type Milestone } from './catalogue.ts';
import type { GalleryImage } from './gallery.ts';
import type { ModelEntry } from './models.ts';
import type { ShapeEntry } from './shapes.ts';

/** An object's id, known to exist: only `parseObjects` makes one. */
export type ObjectId = string & { readonly __brand: 'ObjectId' };

/** Where to read more. Without `lang`, for both languages (Wikipedia has one of each). */
export type Link = { url: string; lang?: 'es' | 'en' };

/** Something worth knowing, already written in both languages: "Día" → "9 h 56 min". */
export type Fact = { label: Localized; value: Localized };

/** When it was found, and by whom (for those not known since antiquity). */
export type Discovery = { date: LooseDate; by: Localized };

/** A planet's main rings, as drawn: from the inner to the outer edge, km from its centre. */
export type Rings = { innerKm: number; outerKm: number };

/**
 * What every object has. `R` is how it refers to another object: an `ObjectId` as
 * written, the object itself once linked.
 */
export interface SpaceObjectBase<R> {
  /** Stable slug, used in URLs and data file names. */
  id: ObjectId;
  name: Localized;
  /** A sentence or two about it, plain and evocative. */
  blurb: Localized;
  links: Link[];
  /**
   * What it circles: a planet's star, a moon's planet, a satellite's Earth. A spacecraft's
   * changes with its orbits (`aroundAt`); this is only one fixed for good (the ISS).
   */
  around?: R;
}

/** A star, a planet, a moon or a small body: something with a radius. */
export interface NaturalBody<R> extends SpaceObjectBase<R> {
  /** Mean radius (gas giants' at the 1-bar level). */
  size: { radiusKm: number };
  facts?: Fact[];
  discovered?: Discovery;
}

/** The Sun. */
export interface Star<R> extends NaturalBody<R> {
  kind: 'star';
}

/** A planet, around the Sun. */
export interface Planet<R> extends NaturalBody<R> {
  kind: 'planet';
  around: R;
  rings?: Rings;
}

/** A moon, around its planet (or a dwarf planet: Charon). */
export interface Moon<R> extends NaturalBody<R> {
  kind: 'moon';
  around: R;
}

/** What a small body is. */
export type SmallBodyClass = 'dwarf-planet' | 'asteroid' | 'comet' | 'kuiper-belt';

/** A dwarf planet, an asteroid, a comet or a Kuiper belt object. */
export interface SmallBody<R> extends NaturalBody<R> {
  kind: 'small';
  around: R;
  class: SmallBodyClass;
}

/** A stretch of time a spacecraft spends circling something, from orbit insertion. */
export type Orbit<R> = { around: R; from: string; to?: string };

/** A mission's milestone, perhaps with whatever it was about (a flyby's planet). */
export type MissionMilestone<R> = Milestone & { with?: R };

/**
 * Where a spacecraft's positions come from: JPL Horizons, by its ID, over the span it
 * covers (fetches are clipped to it; ADR 0002); or for a satellite around Earth, its
 * catalogue number at CelesTrak, whose daily orbital data positions it (ADR 0016).
 */
export type Positions =
  { horizons: string; coverage: { from: string; to: string } } | { celestrak: number };

/** A spacecraft's mission. */
export interface Mission<R> {
  agency: string;
  /** YYYY-MM-DD. */
  launch: string;
  status: 'active' | 'ended';
  /** What it's for, in words, for its card: "Júpiter", "el espacio interestelar". */
  target: Localized;
  /** The objects it visits, of those on the model. */
  targets: R[];
  positions: Positions;
  /** In date order. */
  orbits: Orbit<R>[];
  /** In date order. */
  milestones: MissionMilestone<R>[];
  /** After its last position: it still flies on (the Pioneers), or it's gone (Cassini). */
  afterData: 'coasts' | 'gone';
}

/** A spacecraft. Its size comes with its model (`look.model`, measured by `npm run models`). */
export interface Spacecraft<R> extends SpaceObjectBase<R> {
  kind: 'spacecraft';
  mission: Mission<R>;
}

/** Any object, referring to others as `R`. */
export type AnyObject<R> = Star<R> | Planet<R> | Moon<R> | SmallBody<R> | Spacecraft<R>;

/** What each object's kind is. */
export type ObjectKind = AnyObject<unknown>['kind'];

/** An object as written in `data/objects/*.yaml`: it refers to others by id. */
export type ObjectRecord = AnyObject<ObjectId>;

/**
 * How an object looks, joined by id from the generated indexes and the textures list; `ar`,
 * a natural body's 1 m AR copy (`npm run globes`) and its real longest dimension.
 */
export type Look = {
  map?: string;
  color?: string;
  shape?: ShapeEntry;
  model?: ModelEntry;
  ar?: { lengthM: number };
};

/** What linking adds to every object. */
type Linked = {
  /**
   * Whatever circles it at some time, in the order written: moons, small bodies (the
   * Sun's), spacecraft that orbit it or are fixed to it. `satellitesAt` says which now.
   */
  satellites: SpaceObject[];
  look: Look;
  /** Its pictures (ADR 0017), in the order shown; none yet for most. */
  gallery: GalleryImage[];
};

/**
 * An object in memory, linked: its references are the objects themselves. (Spelled out
 * rather than `AnyObject<SpaceObject>`: TypeScript allows a type to refer to itself only
 * through interfaces.)
 */
export type SpaceObject = (
  | Star<SpaceObject>
  | Planet<SpaceObject>
  | Moon<SpaceObject>
  | SmallBody<SpaceObject>
  | Spacecraft<SpaceObject>
) &
  Linked;

/** The linked catalogue: every object by id. */
export type Objects = ReadonlyMap<ObjectId, SpaceObject>;

/** The objects failed validation; `problems` lists every reason, with its place. */
export class ObjectsError extends Error {
  override name = 'ObjectsError';
  /** Every problem found, each starting with the object it is in. */
  readonly problems: string[];

  constructor(problems: string[]) {
    super(`Objects have ${problems.length} problem(s):\n  ${problems.join('\n  ')}`);
    this.problems = problems;
  }
}

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const LOOSE = /^\d{4}(-\d{2}(-\d{2})?)?$/;
const CLASSES: readonly SmallBodyClass[] = ['dwarf-planet', 'asteroid', 'comet', 'kuiper-belt'];

/** The keys each kind may have; anything else is a typo that would vanish unread. */
const KEYS: Record<ObjectKind, readonly string[]> = {
  star: ['facts', 'discovered', 'size'],
  planet: ['facts', 'discovered', 'size', 'rings'],
  moon: ['facts', 'discovered', 'size'],
  small: ['facts', 'discovered', 'size', 'class'],
  spacecraft: ['mission'],
};
const BASE_KEYS = ['id', 'kind', 'name', 'blurb', 'links', 'around'];
/** The kinds that must say what they circle. */
const AROUND_REQUIRED: readonly ObjectKind[] = ['planet', 'moon', 'small'];

/**
 * Checks parsed objects (every `data/objects/*.yaml`, concatenated) and returns them
 * typed, with their ids made `ObjectId`s. Every reference must name an object in the
 * list, and following `around` must end somewhere (no loops). Collects every problem
 * before throwing an `ObjectsError`, so one run shows everything to fix.
 */
export function parseObjects(data: unknown): ObjectRecord[] {
  if (!Array.isArray(data)) throw new ObjectsError(['objects must be a list']);
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const entry of data) {
    if (isRecord(entry) && typeof entry.id === 'string') {
      if (ids.has(entry.id)) problems.push(`${entry.id}: id is used twice`);
      ids.add(entry.id);
    }
  }

  data.forEach((entry: unknown, index) => {
    const where = isRecord(entry) && typeof entry.id === 'string' ? entry.id : `entry ${index + 1}`;
    const problem = (text: string) => problems.push(`${where}: ${text}`);
    if (!isRecord(entry)) return problem('must be a mapping');
    const check = checker(problem, ids);

    if (typeof entry.id !== 'string' || !SLUG.test(entry.id)) {
      problem('id must be lowercase words joined by hyphens');
    }
    const kind = entry.kind as ObjectKind;
    if (!Object.hasOwn(KEYS, kind)) {
      return problem(`kind must be one of ${Object.keys(KEYS).join(', ')}`);
    }
    const stray = Object.keys(entry).filter(
      (key) => !BASE_KEYS.includes(key) && !KEYS[kind].includes(key),
    );
    if (stray.length > 0) problem(`unexpected ${stray.join(', ')} for a ${kind}`);

    check.localized(entry.name, 'name');
    check.localized(entry.blurb, 'blurb');
    if (
      !Array.isArray(entry.links) ||
      entry.links.length === 0 ||
      !entry.links.every(
        (link) =>
          isRecord(link) &&
          typeof link.url === 'string' &&
          link.url.startsWith('https://') &&
          (link.lang === undefined || link.lang === 'es' || link.lang === 'en'),
      )
    ) {
      problem('links must list at least one { url: https://…, lang?: es | en }');
    }
    if (entry.around !== undefined) {
      check.reference(entry.around, 'around');
      if (entry.around === entry.id) problem('cannot go around itself');
    } else if (AROUND_REQUIRED.includes(kind)) {
      problem(`a ${kind} needs around`);
    }

    if (kind === 'spacecraft') return checkSpacecraft(entry, check, problem);

    if (!isRecord(entry.size) || !isPositive(entry.size.radiusKm)) {
      problem('size needs radiusKm, a positive number');
    }
    if (entry.facts !== undefined) {
      if (!Array.isArray(entry.facts)) problem('facts must be a list');
      else {
        entry.facts.forEach((fact: unknown, i) => {
          const key = `facts[${i}]`;
          if (!isRecord(fact)) return problem(`${key} needs label and value`);
          check.localized(fact.label, `${key}.label`);
          check.localized(fact.value, `${key}.value`);
          return undefined;
        });
      }
    }
    if (entry.discovered !== undefined) {
      const discovered = entry.discovered;
      if (!isRecord(discovered) || !isLoose(discovered.date)) {
        problem('discovered needs a date (YYYY-MM-DD, YYYY-MM or YYYY) and by');
      } else check.localized(discovered.by, 'discovered.by');
    }
    if (kind === 'small' && !CLASSES.includes(entry.class as SmallBodyClass)) {
      problem(`class must be one of ${CLASSES.join(', ')}`);
    }
    if (kind === 'planet' && entry.rings !== undefined) {
      const rings = entry.rings;
      if (
        !isRecord(rings) ||
        !isPositive(rings.innerKm) ||
        !isPositive(rings.outerKm) ||
        rings.innerKm >= rings.outerKm
      ) {
        problem('rings needs innerKm and outerKm, positive, inner first');
      }
    }
    return undefined;
  });

  // Up from anything, `around` must reach something that circles nothing.
  const around = new Map(
    data.flatMap((entry: unknown) =>
      isRecord(entry) && typeof entry.id === 'string' && typeof entry.around === 'string'
        ? [[entry.id, entry.around] as const]
        : [],
    ),
  );
  for (const start of around.keys()) {
    const seen = new Set<string>();
    let at: string | undefined = start;
    while (at !== undefined && !seen.has(at)) {
      seen.add(at);
      at = around.get(at);
    }
    if (at === start) problems.push(`${start}: around goes round in a loop`);
  }

  if (problems.length > 0) throw new ObjectsError(problems);
  return data as ObjectRecord[];
}

/** A spacecraft's own field: its mission. */
function checkSpacecraft(
  entry: Record<string, unknown>,
  check: ReturnType<typeof checker>,
  problem: (text: string) => void,
) {
  const mission = entry.mission;
  if (!isRecord(mission)) return problem('mission is required');
  if (typeof mission.agency !== 'string' || mission.agency.trim() === '') {
    problem('mission.agency is required');
  }
  if (typeof mission.launch !== 'string' || !DAY.test(mission.launch)) {
    problem('mission.launch must be YYYY-MM-DD');
  }
  if (mission.status !== 'active' && mission.status !== 'ended') {
    problem('mission.status must be active or ended');
  }
  check.localized(mission.target, 'mission.target');
  const positions = mission.positions;
  if (isRecord(positions) && positions.celestrak !== undefined) {
    if (!Number.isInteger(positions.celestrak) || (positions.celestrak as number) <= 0) {
      problem('mission.positions.celestrak must be a catalogue number, such as 25544');
    }
  } else if (
    !isRecord(positions) ||
    typeof positions.horizons !== 'string' ||
    !/^-?\d+$/.test(positions.horizons) ||
    !isRecord(positions.coverage) ||
    typeof positions.coverage.from !== 'string' ||
    !DAY.test(positions.coverage.from) ||
    typeof positions.coverage.to !== 'string' ||
    !DAY.test(positions.coverage.to) ||
    positions.coverage.from >= positions.coverage.to
  ) {
    problem(
      'mission.positions needs { horizons: "-61" (quoted), coverage: { from, to } } or { celestrak }',
    );
  }
  if (mission.afterData !== 'coasts' && mission.afterData !== 'gone') {
    problem('mission.afterData must be coasts or gone');
  }
  if (!Array.isArray(mission.targets)) problem('mission.targets must be a list of ids');
  else mission.targets.forEach((target, i) => check.reference(target, `mission.targets[${i}]`));

  if (!Array.isArray(mission.orbits)) problem('mission.orbits must be a list (it can be empty)');
  else {
    let previous = '';
    mission.orbits.forEach((orbit: unknown, i) => {
      const key = `mission.orbits[${i}]`;
      if (!isRecord(orbit) || typeof orbit.from !== 'string' || !DAY.test(orbit.from)) {
        return problem(`${key} needs around and from (YYYY-MM-DD)`);
      }
      check.reference(orbit.around, `${key}.around`);
      if (orbit.to !== undefined && (typeof orbit.to !== 'string' || !(orbit.to > orbit.from))) {
        problem(`${key}.to must be a YYYY-MM-DD after from`);
      }
      if (orbit.from < previous) problem(`${key} is out of date order`);
      previous = typeof orbit.to === 'string' ? orbit.to : orbit.from;
      return undefined;
    });
  }

  if (!Array.isArray(mission.milestones)) {
    return problem('mission.milestones must be a list (it can be empty)');
  }
  let previous = '';
  mission.milestones.forEach((milestone: unknown, i) => {
    const key = `mission.milestones[${i}]`;
    if (!isRecord(milestone)) return problem(`${key} must be a mapping`);
    if (milestone.encounter !== undefined && typeof milestone.encounter !== 'boolean') {
      problem(`${key}.encounter must be true or false`);
    }
    if (!isLoose(milestone.date)) {
      problem(`${key}.date must be YYYY-MM-DD, YYYY-MM or YYYY`);
    } else if (milestone.encounter === true && !DAY.test(milestone.date)) {
      problem(`${key} is an encounter, so its date needs a day (YYYY-MM-DD)`);
    } else {
      if (milestone.date < previous) problem(`${key} is out of date order`);
      previous = milestone.date;
    }
    if (milestone.with !== undefined) check.reference(milestone.with, `${key}.with`);
    check.localized(milestone, key, ['date', 'encounter', 'with']);
    return undefined;
  });
}

/** Checks for text in both languages and for references, reporting through `problem`. */
function checker(problem: (text: string) => void, ids: ReadonlySet<string>) {
  return {
    /**
     * Text in both languages. Anything else in it is a mistake: in YAML's `{ … }` form an
     * unquoted comma ends the text, and what followed becomes a key of its own.
     * @param also Other keys the mapping may have (a milestone's date).
     */
    localized(value: unknown, key: string, also: readonly string[] = []) {
      if (!isRecord(value)) return problem(`${key} needs es and en`);
      for (const lang of ['es', 'en']) {
        if (typeof value[lang] !== 'string' || value[lang].trim() === '') {
          problem(`${key}.${lang} is missing`);
        }
      }
      const stray = Object.keys(value).filter((k) => !['es', 'en', ...also].includes(k));
      if (stray.length > 0) {
        problem(`${key} has unexpected ${stray.join(', ')} (a comma in unquoted text?)`);
      }
      return undefined;
    },
    /** An id that must name an object in the list. */
    reference(value: unknown, key: string) {
      if (typeof value !== 'string' || !ids.has(value)) {
        problem(`${key} is ${JSON.stringify(value)}, which is no object's id`);
      }
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPositive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function isLoose(value: unknown): value is string {
  return typeof value === 'string' && LOOSE.test(value);
}

/** What `linkCatalogue` joins to each object by id; each part may be missing. */
export type Generated = {
  /** Texture files, under `textures/`. */
  maps?: Readonly<Record<string, string>>;
  /** A plain colour for a body without a map. */
  colors?: Readonly<Record<string, string>>;
  shapes?: readonly ShapeEntry[];
  models?: readonly ModelEntry[];
  gallery?: ReadonlyMap<string, GalleryImage[]>;
  /** The natural bodies' AR copies: each one's real longest dimension, by id. */
  ar?: ReadonlyMap<string, number>;
};

/**
 * Links checked records into the in-memory catalogue: each reference becomes the object
 * it names, each object lists its `satellites`, and its look and pictures are joined by
 * id from `generated`. Throws on a reference to an object that isn't there. The records
 * aren't changed.
 */
export function linkCatalogue(records: readonly ObjectRecord[], generated: Generated): Objects {
  const objects = new Map<ObjectId, SpaceObject>();
  // First every object, references still ids; then the references, now that all exist.
  // The objects are new here, so filling them in place is safe.
  for (const record of records) {
    const look: Look = {};
    const map = generated.maps?.[record.id];
    const color = generated.colors?.[record.id];
    const shape = generated.shapes?.find((entry) => entry.id === record.id);
    const model = generated.models?.find((entry) => entry.id === record.id);
    if (map) look.map = map;
    if (color) look.color = color;
    if (shape) look.shape = shape;
    if (model) look.model = model;
    const arLength = generated.ar?.get(record.id);
    if (arLength) look.ar = { lengthM: arLength };
    const object = {
      ...record,
      satellites: [],
      look,
      gallery: generated.gallery?.get(record.id) ?? [],
    };
    objects.set(record.id, object as unknown as SpaceObject);
  }
  const get = (id: ObjectId, from: ObjectId): SpaceObject => {
    const found = objects.get(id);
    if (!found) throw new Error(`${from} refers to ${id}, which isn't in the catalogue`);
    return found;
  };
  for (const record of records) {
    const object = objects.get(record.id)!;
    const parents = new Set<SpaceObject>();
    if (record.around !== undefined) {
      object.around = get(record.around, record.id);
      parents.add(object.around);
    }
    if (record.kind === 'spacecraft' && object.kind === 'spacecraft') {
      const { mission } = record;
      object.mission = {
        ...mission,
        targets: mission.targets.map((id) => get(id, record.id)),
        orbits: mission.orbits.map((orbit) => ({ ...orbit, around: get(orbit.around, record.id) })),
        milestones: mission.milestones.map(({ with: what, ...milestone }) =>
          what === undefined ? milestone : { ...milestone, with: get(what, record.id) },
        ),
      };
      for (const orbit of object.mission.orbits) parents.add(orbit.around);
    }
    for (const parent of parents) parent.satellites.push(object);
  }
  return objects;
}

/** The object with this id, if there is one: how an id from outside (the address) finds it. */
export function findObject(objects: Objects, id: string): SpaceObject | undefined {
  return objects.get(id as ObjectId);
}

/**
 * What an object circles at `instantMs` (UTC ms): a natural body's parent always; a
 * spacecraft's planet while one of its orbits covers the instant (from its first day
 * to the start of `to`), else what it's fixed to (Earth, for the ISS), else nothing
 * (in cruise around the Sun, or the Sun itself).
 */
export function aroundAt(object: SpaceObject, instantMs: number): SpaceObject | undefined {
  if (object.kind !== 'spacecraft') return object.around;
  const orbit = object.mission.orbits.find(
    ({ from, to }) =>
      looseDateStart(from) <= instantMs && (to === undefined || instantMs < looseDateStart(to)),
  );
  return orbit?.around ?? object.around;
}

/** What circles `object` at `instantMs`: its satellites whose `aroundAt` is it. */
export function satellitesAt(object: SpaceObject, instantMs: number): SpaceObject[] {
  return object.satellites.filter((satellite) => aroundAt(satellite, instantMs) === object);
}
