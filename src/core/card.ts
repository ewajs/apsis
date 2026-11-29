/**
 * What an object's card says at one instant (docs/guides/objects.md): where it is now,
 * what it is, one level up and what circles it, its pictures and where to read more.
 * Pure: the card component only lays it out and formats the numbers.
 */
import type { LooseDate } from './catalogue.ts';
import type { Facts } from './facts.ts';
import type { GalleryImage } from './gallery.ts';
import {
  aroundAt,
  satellitesAt,
  type Link,
  type ObjectKind,
  type SmallBodyClass,
  type SpaceObject,
} from './objects.ts';
import type { ShapeEntry } from './shapes.ts';
import { lightTimeSeconds } from './units.ts';

/** A language Apsis speaks, as text in the objects has it. */
export type Lang = 'es' | 'en';

/** A number about where the object is now; the card labels and formats it. */
export type LiveRow =
  | { kind: 'from-sun'; km: number }
  | { kind: 'from-earth'; km: number }
  | { kind: 'light-time'; seconds: number }
  | { kind: 'speed'; kmS: number };

/** Another object to go to from the card. */
export type CardLink = { id: string; name: string };

/** What circles the object now, of one kind: its moons, the spacecraft orbiting it… */
export type CardGroup = { kind: ObjectKind; items: CardLink[] };

/**
 * A spacecraft that circles an object but isn't on the model yet (until step 9.5): its
 * name, what it circles and, for an orbiter, from when and until when (UTC ms).
 */
export type Unmodelled = {
  id: string;
  name: string;
  kind: 'spacecraft';
  around: string;
  fromMs?: number;
  toMs?: number;
};

/** An object's card at one instant, in one language. */
export type CardView = {
  id: string;
  kind: ObjectKind;
  name: string;
  /**
   * One level up (ADR 0019): what it circles now; the whole solar system for what circles
   * the Sun (its overview, not the Sun's card); none for the Sun.
   */
  up?: CardLink | 'solar-system';
  /** Where it is now; `null` when there's no position for this instant. */
  live: LiveRow[] | null;
  /** Whether that position is computed from daily orbital elements (ADR 0015). */
  computed: boolean;
  /** What a small body is. */
  class?: SmallBodyClass;
  /** An irregular body's real shape, for its credit. */
  shape?: ShapeEntry;
  /** Its 1 m AR copy, if it has one: its real longest dimension, for the scale. */
  ar?: { lengthM: number };
  /** Its mean radius, for a natural body. */
  radiusKm?: number;
  facts: { label: string; value: string }[];
  discovered?: { date: LooseDate; by: string };
  blurb: string;
  /** What circles it now, by kind: planets, moons, small bodies, spacecraft. */
  down: CardGroup[];
  gallery: GalleryImage[];
  /** Its links for this language: Wikipedia in it, and those for both. */
  links: Link[];
};

/** The order of the groups of what circles an object. */
const GROUPS: readonly ObjectKind[] = ['planet', 'moon', 'small', 'spacecraft'];

/**
 * The card for `object` at `instantMs` (UTC ms), in `lang`.
 * @param context `position`: its distances and speed now (`factsAt`), or `null` with no
 *   position; `computed`: whether that comes from daily orbital elements; `unmodelled`:
 *   the spacecraft circling things, until they're on the model.
 * @example cardView(jupiter, Date.UTC(2026, 10, 29), { lang: 'es', position, unmodelled })
 *   // { name: 'Júpiter', up: 'solar-system', down: [{ kind: 'moon', … }, …], … }
 */
export function cardView(
  object: SpaceObject,
  instantMs: number,
  context: {
    lang: Lang;
    position: Facts | null;
    computed?: boolean;
    unmodelled?: readonly Unmodelled[];
  },
): CardView {
  const { lang, position, computed = false, unmodelled = [] } = context;
  const parent = aroundAt(object, instantMs);
  const natural = object.kind !== 'spacecraft' ? object : undefined;
  const view: CardView = {
    id: object.id,
    kind: object.kind,
    name: object.name[lang],
    live: position && liveRows(object, position),
    computed: computed && position !== null,
    facts: (natural?.facts ?? []).map(({ label, value }) => ({
      label: label[lang],
      value: value[lang],
    })),
    blurb: object.blurb[lang],
    down: down(object, instantMs, lang, unmodelled),
    gallery: object.gallery,
    links: object.links.filter((link) => link.lang === undefined || link.lang === lang),
  };
  if (parent?.kind === 'star' || (!parent && object.kind !== 'star')) view.up = 'solar-system';
  else if (parent) view.up = { id: parent.id, name: parent.name[lang] };
  if (natural) view.radiusKm = natural.size.radiusKm;
  if (object.kind === 'small') view.class = object.class;
  if (object.look.shape) view.shape = object.look.shape;
  if (object.look.ar) view.ar = object.look.ar;
  if (natural?.discovered) {
    view.discovered = { date: natural.discovered.date, by: natural.discovered.by[lang] };
  }
  return view;
}

/**
 * The numbers worth showing: the Sun's distance from Earth and the signal time; Earth's
 * distance from the Sun and speed; everything for the rest.
 */
function liveRows(object: SpaceObject, position: Facts): LiveRow[] {
  const rows: LiveRow[] = [];
  if (object.kind !== 'star') rows.push({ kind: 'from-sun', km: position.fromSunKm });
  if (object.id !== 'earth' && position.fromEarthKm !== null) {
    rows.push(
      { kind: 'from-earth', km: position.fromEarthKm },
      { kind: 'light-time', seconds: lightTimeSeconds(position.fromEarthKm) },
    );
  }
  if (object.kind !== 'star') rows.push({ kind: 'speed', kmS: position.speedKmS });
  return rows;
}

/** What circles the object at the instant, from the model and from what isn't on it yet. */
function down(
  object: SpaceObject,
  instantMs: number,
  lang: Lang,
  unmodelled: readonly Unmodelled[],
): CardGroup[] {
  const links = [
    ...satellitesAt(object, instantMs).map((s) => ({ id: s.id, name: s.name[lang], kind: s.kind })),
    ...unmodelled.filter(
      (other) =>
        other.around === object.id &&
        (other.fromMs === undefined || other.fromMs <= instantMs) &&
        (other.toMs === undefined || instantMs < other.toMs),
    ),
  ];
  return GROUPS.flatMap((kind) => {
    const items = links.filter((link) => link.kind === kind).map(({ id, name }) => ({ id, name }));
    return items.length > 0 ? [{ kind, items }] : [];
  });
}
