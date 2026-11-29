import { describe, expect, it } from 'vitest';
import { cardView, type Unmodelled } from './card.ts';
import { findObject, linkCatalogue, parseObjects } from './objects.ts';

const text = (es: string, en = es) => ({ es, en });
const body = (id: string, kind: string, name: [string, string], around?: string) => ({
  id,
  kind,
  name: text(...name),
  blurb: text(`Sobre ${name[0]}.`, `About ${name[1]}.`),
  links: [
    { url: `https://es.wikipedia.org/wiki/${name[0]}`, lang: 'es' },
    { url: `https://en.wikipedia.org/wiki/${name[1]}`, lang: 'en' },
    { url: `https://science.nasa.gov/${id}/` },
  ],
  size: { radiusKm: 1000 },
  ...(around && { around }),
});

const objects = linkCatalogue(
  parseObjects([
    body('sun', 'star', ['Sol', 'Sun']),
    {
      ...body('jupiter', 'planet', ['Júpiter', 'Jupiter'], 'sun'),
      facts: [{ label: text('Día', 'Day'), value: text('9 h 56 min') }],
    },
    { ...body('io', 'moon', ['Ío', 'Io'], 'jupiter') },
    { ...body('ceres', 'small', ['Ceres', 'Ceres'], 'sun'), class: 'dwarf-planet' },
    {
      ...body('earth', 'planet', ['Tierra', 'Earth'], 'sun'),
      discovered: { date: '1781-03-13', by: text('Alguien', 'Someone') },
    },
  ]),
  {},
);
const get = (id: string) => findObject(objects, id)!;
const now = Date.UTC(2026, 10, 29);
const position = { fromSunKm: 778e6, fromEarthKm: 700e6, speedKmS: 13 };

/** Juno, not on the model yet, around Jupiter from 2016 to 2028. */
const unmodelled: Unmodelled[] = [
  {
    id: 'juno',
    name: 'Juno',
    kind: 'spacecraft',
    around: 'jupiter',
    fromMs: Date.UTC(2016, 6, 6),
    toMs: Date.UTC(2028, 8, 1),
  },
];

describe('cardView', () => {
  it('says it all in the language asked for', () => {
    const card = cardView(get('jupiter'), now, { lang: 'en', position, unmodelled });
    expect(card).toMatchObject({
      id: 'jupiter',
      kind: 'planet',
      name: 'Jupiter',
      blurb: 'About Jupiter.',
      radiusKm: 1000,
      facts: [{ label: 'Day', value: '9 h 56 min' }],
      gallery: [],
    });
    expect(card.links.map((link) => link.url)).toEqual([
      'https://en.wikipedia.org/wiki/Jupiter',
      'https://science.nasa.gov/jupiter/',
    ]);
  });

  it('goes up to the solar system from a planet, and nowhere from the Sun', () => {
    expect(cardView(get('jupiter'), now, { lang: 'es', position }).up).toBe('solar-system');
    expect(cardView(get('sun'), now, { lang: 'es', position })).not.toHaveProperty('up');
  });

  it('lists what circles it now, by kind', () => {
    expect(cardView(get('sun'), now, { lang: 'es', position }).down).toEqual([
      {
        kind: 'planet',
        items: [
          { id: 'jupiter', name: 'Júpiter' },
          { id: 'earth', name: 'Tierra' },
        ],
      },
      { kind: 'small', items: [{ id: 'ceres', name: 'Ceres' }] },
    ]);
    expect(cardView(get('jupiter'), now, { lang: 'es', position, unmodelled }).down).toEqual([
      { kind: 'moon', items: [{ id: 'io', name: 'Ío' }] },
      { kind: 'spacecraft', items: [{ id: 'juno', name: 'Juno' }] },
    ]);
    // Before Juno arrived, only Io.
    const cruise = cardView(get('jupiter'), Date.UTC(2014, 0, 1), {
      lang: 'es',
      position,
      unmodelled,
    });
    expect(cruise.down).toEqual([{ kind: 'moon', items: [{ id: 'io', name: 'Ío' }] }]);
  });

  it('measures what matters for each: the Sun from Earth, Earth from the Sun', () => {
    expect(cardView(get('jupiter'), now, { lang: 'es', position }).live).toEqual([
      { kind: 'from-sun', km: 778e6 },
      { kind: 'from-earth', km: 700e6 },
      { kind: 'light-time', seconds: expect.closeTo(2335, 0) as number },
      { kind: 'speed', kmS: 13 },
    ]);
    expect(
      cardView(get('sun'), now, { lang: 'es', position }).live?.map((row) => row.kind),
    ).toEqual(['from-earth', 'light-time']);
    expect(
      cardView(get('earth'), now, {
        lang: 'es',
        position: { ...position, fromEarthKm: 0 },
      }).live?.map((row) => row.kind),
    ).toEqual(['from-sun', 'speed']);
  });

  it('says what a small body is, and goes up from a moon to its planet', () => {
    expect(cardView(get('ceres'), now, { lang: 'es', position }).class).toBe('dwarf-planet');
    expect(cardView(get('io'), now, { lang: 'es', position }).up).toEqual({
      id: 'jupiter',
      name: 'Júpiter',
    });
  });

  it('says whether the position is computed, only when there is one', () => {
    expect(cardView(get('io'), now, { lang: 'es', position, computed: true }).computed).toBe(true);
    expect(cardView(get('io'), now, { lang: 'es', position: null, computed: true }).computed).toBe(
      false,
    );
  });

  it('says so when there is no position', () => {
    expect(cardView(get('jupiter'), now, { lang: 'es', position: null }).live).toBeNull();
  });

  it('gives the discovery, when there is one', () => {
    expect(cardView(get('earth'), now, { lang: 'es', position }).discovered).toEqual({
      date: '1781-03-13',
      by: 'Alguien',
    });
    expect(cardView(get('jupiter'), now, { lang: 'es', position })).not.toHaveProperty(
      'discovered',
    );
  });
});
