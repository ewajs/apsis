/**
 * What an object's card says at one instant (docs/guides/objects.md): where it is now,
 * what it is, one level up and what circles it, its pictures and where to read more.
 * Pure: the card component only lays it out and formats the numbers.
 */
import { milestonesAround, type LooseDate } from './catalogue.ts';
import type { EarthOrbitFacts, Facts } from './facts.ts';
import type { GalleryImage } from './gallery.ts';
import {
  aroundAt,
  satellitesAt,
  type Link,
  type ObjectKind,
  type SmallBodyClass,
  type SpaceObject,
} from './objects.ts';
import type { ModelEntry } from './models.ts';
import type { ShapeEntry } from './shapes.ts';
import { lightTimeSeconds } from './units.ts';

/** A language Apsis speaks, as text in the objects has it. */
export type Lang = 'es' | 'en';

/**
 * A number about where the object is now; the card labels and formats it. A satellite
 * around Earth gets its height, its speed relative to Earth and the time a turn takes.
 */
export type LiveRow =
  | { kind: 'from-sun'; km: number }
  | { kind: 'from-earth'; km: number }
  | { kind: 'light-time'; seconds: number }
  | { kind: 'speed'; kmS: number }
  | { kind: 'altitude'; km: number }
  | { kind: 'speed-earth'; kmS: number }
  | { kind: 'period'; seconds: number };

/** A satellite's orbit around Earth (ADR 0016), as the shell works it out. */
export type AroundEarth = {
  /** Its height and speed now; `null` too far from the data's date to compute. */
  facts: EarthOrbitFacts | null;
  periodSeconds: number;
  /** The orbital data's date, UTC ms. */
  epochMs: number;
};

/** A milestone, dated, in the language asked for. */
export type CardMilestone = { date: LooseDate; text: string };

/** Another object to go to from the card. */
export type CardLink = { id: string; name: string };

/** What circles the object now, of one kind: its moons, the spacecraft orbiting it… */
export type CardGroup = { kind: ObjectKind; items: CardLink[] };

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
  /**
   * When that position isn't the spacecraft's measured path (ADR 0022): its `plan`, which
   * may still change, or a two-body `projection` past the end of its data.
   */
  estimate?: 'plan' | 'projection';
  /** What a small body is. */
  class?: SmallBodyClass;
  /** An irregular body's real shape, for its credit. */
  shape?: ShapeEntry;
  /** A natural body's 1 m AR copy, if it has one: its real longest dimension. */
  ar?: { lengthM: number };
  /** A spacecraft's model, if it has one: its credit, and its sizes for AR. */
  model?: ModelEntry;
  /**
   * A spacecraft's mission: who flies it, what for, how it stands, and its last and next
   * milestones around the instant.
   */
  mission?: {
    agency: string;
    target: string;
    status: 'active' | 'ended';
    last?: CardMilestone;
    next?: CardMilestone;
  };
  /** A satellite's orbital data (ADR 0016): its date, and whether the instant is near it. */
  satellite?: { epochMs: number; current: boolean };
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
 *   position; `computed`: whether that comes from daily orbital elements; `estimate`: what
 *   kind of guess the position is, if it is one; `aroundEarth`: a satellite's orbit, which
 *   its numbers then come from.
 * @example cardView(jupiter, Date.UTC(2026, 10, 29), { lang: 'es', position })
 *   // { name: 'Júpiter', up: 'solar-system', down: [{ kind: 'moon', … }, …], … }
 */
export function cardView(
  object: SpaceObject,
  instantMs: number,
  context: {
    lang: Lang;
    position: Facts | null;
    computed?: boolean;
    estimate?: CardView['estimate'];
    aroundEarth?: AroundEarth;
  },
): CardView {
  const { lang, position, computed = false, estimate, aroundEarth } = context;
  const parent = aroundAt(object, instantMs);
  const natural = object.kind !== 'spacecraft' ? object : undefined;
  const view: CardView = {
    id: object.id,
    kind: object.kind,
    name: object.name[lang],
    live: aroundEarth ? earthRows(aroundEarth) : position && liveRows(object, position),
    computed: computed && position !== null,
    ...(estimate && position && { estimate }),
    facts: (natural?.facts ?? []).map(({ label, value }) => ({
      label: label[lang],
      value: value[lang],
    })),
    blurb: object.blurb[lang],
    down: down(object, instantMs, lang),
    gallery: object.gallery,
    links: object.links.filter((link) => link.lang === undefined || link.lang === lang),
  };
  if (parent?.kind === 'star' || (!parent && object.kind !== 'star')) view.up = 'solar-system';
  else if (parent) view.up = { id: parent.id, name: parent.name[lang] };
  if (natural) view.radiusKm = natural.size.radiusKm;
  if (object.kind === 'small') view.class = object.class;
  if (object.look.shape) view.shape = object.look.shape;
  if (object.look.ar) view.ar = object.look.ar;
  if (object.look.model) view.model = object.look.model;
  if (object.kind === 'spacecraft') {
    const { agency, target, status, milestones } = object.mission;
    const { last, next } = milestonesAround(milestones, instantMs);
    const dated = (m: (typeof milestones)[number]) => ({ date: m.date, text: m[lang] });
    view.mission = {
      agency,
      target: target[lang],
      status,
      ...(last && { last: dated(last) }),
      ...(next && { next: dated(next) }),
    };
  }
  if (aroundEarth) {
    view.satellite = { epochMs: aroundEarth.epochMs, current: aroundEarth.facts !== null };
  }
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

/** A satellite's numbers around Earth, or none when its orbit can't be computed. */
function earthRows({ facts, periodSeconds }: AroundEarth): LiveRow[] | null {
  if (!facts) return null;
  return [
    { kind: 'altitude', km: facts.altitudeKm },
    { kind: 'speed-earth', kmS: facts.speedKmS },
    { kind: 'period', seconds: periodSeconds },
  ];
}

/** What circles the object at the instant, by kind. */
function down(object: SpaceObject, instantMs: number, lang: Lang): CardGroup[] {
  const links = satellitesAt(object, instantMs).map((s) => ({
    id: s.id,
    name: s.name[lang],
    kind: s.kind,
  }));
  return GROUPS.flatMap((kind) => {
    const items = links.filter((link) => link.kind === kind).map(({ id, name }) => ({ id, name }));
    return items.length > 0 ? [{ kind, items }] : [];
  });
}
