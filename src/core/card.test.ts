import { describe, expect, it } from 'vitest';
import { cardView } from './card.ts';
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
    {
      id: 'juno',
      kind: 'spacecraft',
      name: text('Juno'),
      blurb: text('Orbita Júpiter.', 'Orbits Jupiter.'),
      links: [{ url: 'https://science.nasa.gov/mission/juno/' }],
      mission: {
        agency: 'NASA',
        launch: '2011-08-05',
        status: 'active',
        target: text('Júpiter', 'Jupiter'),
        targets: ['jupiter'],
        positions: { horizons: '-61', coverage: { from: '2011-08-06', to: '2028-09-01' } },
        orbits: [{ around: 'jupiter', from: '2016-07-06', to: '2028-09-01' }],
        milestones: [
          { date: '2016-07-05', ...text('Llega a Júpiter', 'Arrives at Jupiter') },
          { date: '2027', ...text('Termina', 'Ends') },
        ],
        afterData: 'coasts',
      },
    },
    {
      id: 'iss',
      kind: 'spacecraft',
      around: 'earth',
      name: text('ISS'),
      blurb: text('Una estación.', 'A station.'),
      links: [{ url: 'https://www.nasa.gov/international-space-station/' }],
      mission: {
        agency: 'NASA',
        launch: '1998-11-20',
        status: 'active',
        target: text('Órbita terrestre', 'Earth orbit'),
        targets: [],
        positions: { celestrak: 25544 },
        orbits: [],
        milestones: [],
        afterData: 'gone',
      },
    },
  ]),
  {},
);
const get = (id: string) => findObject(objects, id)!;
const now = Date.UTC(2026, 10, 29);
const position = { fromSunKm: 778e6, fromEarthKm: 700e6, speedKmS: 13 };

describe('cardView', () => {
  it('says it all in the language asked for', () => {
    const card = cardView(get('jupiter'), now, { lang: 'en', position });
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
    expect(cardView(get('jupiter'), now, { lang: 'es', position }).down).toEqual([
      { kind: 'moon', items: [{ id: 'io', name: 'Ío' }] },
      { kind: 'spacecraft', items: [{ id: 'juno', name: 'Juno' }] },
    ]);
    // Before Juno arrived, only Io.
    const cruise = cardView(get('jupiter'), Date.UTC(2014, 0, 1), {
      lang: 'es',
      position,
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

  it('says when a position is a flight plan, only when there is one', () => {
    expect(cardView(get('juno'), now, { lang: 'es', position, estimate: 'plan' }).estimate).toBe(
      'plan',
    );
    expect(cardView(get('juno'), now, { lang: 'es', position }).estimate).toBeUndefined();
    expect(
      cardView(get('juno'), now, { lang: 'es', position: null, estimate: 'plan' }).estimate,
    ).toBeUndefined();
  });

  it("tells a spacecraft's mission, its milestones around the instant, and goes up", () => {
    const juno = cardView(get('juno'), now, { lang: 'es', position });
    expect(juno.mission).toEqual({
      agency: 'NASA',
      target: 'Júpiter',
      status: 'active',
      last: { date: '2016-07-05', text: 'Llega a Júpiter' },
      next: { date: '2027', text: 'Termina' },
    });
    expect(juno.up).toEqual({ id: 'jupiter', name: 'Júpiter' });
    // In cruise, up is the whole solar system.
    expect(cardView(get('juno'), Date.UTC(2014, 0, 1), { lang: 'es', position }).up).toBe(
      'solar-system',
    );
  });

  it("gives a satellite's numbers around Earth, while its data holds", () => {
    const orbit = {
      facts: { altitudeKm: 420, speedKmS: 7.66 },
      periodSeconds: 5_550,
      epochMs: now,
    };
    const iss = cardView(get('iss'), now, { lang: 'es', position, aroundEarth: orbit });
    expect(iss.live).toEqual([
      { kind: 'altitude', km: 420 },
      { kind: 'speed-earth', kmS: 7.66 },
      { kind: 'period', seconds: 5_550 },
    ]);
    expect(iss.satellite).toEqual({ epochMs: now, current: true });
    expect(iss.up).toEqual({ id: 'earth', name: 'Tierra' });
    const stale = cardView(get('iss'), now, {
      lang: 'es',
      position,
      aroundEarth: { ...orbit, facts: null },
    });
    expect(stale.live).toBeNull();
    expect(stale.satellite?.current).toBe(false);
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
