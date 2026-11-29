import { describe, expect, it } from 'vitest';
import {
  aroundAt,
  findObject,
  linkCatalogue,
  ObjectsError,
  parseObjects,
  satellitesAt,
} from './objects.ts';

const text = (es: string, en = es) => ({ es, en });
const links = [{ url: 'https://example.org/' }];
const natural = (id: string, kind: string, around?: string) => ({
  id,
  kind,
  name: text(id),
  blurb: text('Algo.', 'Something.'),
  links,
  size: { radiusKm: 1000 },
  ...(around && { around }),
});

/** A Sun, Jupiter, Io, an asteroid and Juno, which orbits Jupiter from 2016-07-06. */
const valid = () => [
  natural('sun', 'star'),
  {
    ...natural('jupiter', 'planet', 'sun'),
    facts: [{ label: text('Día', 'Day'), value: text('9 h 56 min') }],
  },
  natural('io', 'moon', 'jupiter'),
  { ...natural('psyche-asteroid', 'small', 'sun'), class: 'asteroid' },
  {
    id: 'juno',
    kind: 'spacecraft',
    name: text('Juno'),
    blurb: text('Orbita Júpiter.', 'Orbits Jupiter.'),
    links,
    mission: {
      agency: 'NASA',
      launch: '2011-08-05',
      status: 'active',
      target: text('Júpiter', 'Jupiter'),
      targets: ['jupiter'],
      positions: { horizons: '-61', coverage: { from: '2011-08-06', to: '2028-09-01' } },
      orbits: [{ around: 'jupiter', from: '2016-07-06', to: '2028-09-01' }],
      milestones: [
        { date: '2016-07-05', encounter: true, with: 'jupiter', ...text('Llega', 'Arrives') },
        { date: '2021-06-07', ...text('Pasa', 'Passes') },
      ],
      afterData: 'gone',
    },
  },
];

const problems = (data: unknown): string[] => {
  try {
    parseObjects(data);
  } catch (error) {
    if (error instanceof ObjectsError) return error.problems;
    throw error;
  }
  return [];
};

describe('parseObjects', () => {
  it('accepts every kind, with its references', () => {
    expect(parseObjects(valid()).map((object) => object.id)).toEqual([
      'sun',
      'jupiter',
      'io',
      'psyche-asteroid',
      'juno',
    ]);
  });

  it('refuses references to objects that are not there', () => {
    const data = valid();
    data[2] = natural('io', 'moon', 'jupyter');
    expect(problems(data)).toEqual(['io: around is "jupyter", which is no object\'s id']);
  });

  it("enforces each kind's own requirements", () => {
    expect(
      problems([
        natural('sun', 'star'),
        natural('mars', 'planet'),
        { ...natural('ceres', 'small', 'sun'), class: 'rock' },
        { ...natural('saturn', 'planet', 'sun'), rings: { innerKm: 9, outerKm: 3 } },
        { ...natural('earth', 'planet', 'sun'), class: 'asteroid' },
        natural('pulsar', 'neutron-star'),
      ]),
    ).toEqual([
      'mars: a planet needs around',
      'ceres: class must be one of dwarf-planet, asteroid, comet, kuiper-belt',
      'saturn: rings needs innerKm and outerKm, positive, inner first',
      'earth: unexpected class for a planet',
      'pulsar: kind must be one of star, planet, moon, small, spacecraft',
    ]);
  });

  it('checks text, links and sizes', () => {
    expect(
      problems([
        {
          ...natural('sun', 'star'),
          name: { es: 'Sol' },
          links: [{ url: 'http://example.org/' }],
          size: { radiusKm: 0 },
          facts: [{ label: { es: 'Día', en: 'Day', extra: 'x' }, value: text('1') }],
        },
      ]),
    ).toEqual([
      'sun: name.en is missing',
      'sun: links must list at least one { url: https://…, lang?: es | en }',
      'sun: size needs radiusKm, a positive number',
      'sun: facts[0].label has unexpected extra (a comma in unquoted text?)',
    ]);
  });

  it("checks a spacecraft's mission, its references included", () => {
    const data = valid();
    const juno = data[4] as Record<string, unknown> & { mission: Record<string, unknown> };
    juno.mission = {
      ...juno.mission,
      targets: ['jupiter', 'europa'],
      orbits: [{ around: 'jupiter', from: '2016-07-06', to: '2016-01-01' }],
      afterData: 'drifts',
    };
    expect(problems(data)).toEqual([
      'juno: mission.afterData must be coasts or gone',
      'juno: mission.targets[1] is "europa", which is no object\'s id',
      'juno: mission.orbits[0].to must be a YYYY-MM-DD after from',
    ]);
  });

  it('refuses repeated ids and loops', () => {
    expect(
      problems([
        natural('a', 'moon', 'b'),
        natural('b', 'moon', 'a'),
        natural('b', 'moon', 'a'),
        natural('c', 'moon', 'c'),
      ]),
    ).toEqual([
      'b: id is used twice',
      'c: cannot go around itself',
      'a: around goes round in a loop',
      'b: around goes round in a loop',
      'c: around goes round in a loop',
    ]);
  });
});

describe('linkCatalogue', () => {
  const records = parseObjects(valid());
  const objects = linkCatalogue(records, {
    maps: { jupiter: '2k_jupiter.jpg' },
    colors: { 'psyche-asteroid': '#8d877d' },
    models: [
      {
        id: 'juno',
        file: 'juno.glb',
        lengthM: 20,
        dimensionsM: [20, 4, 9],
        credit: 'NASA',
        licence: 'Public domain',
        ours: false,
      },
    ],
  });
  const get = (id: string) => findObject(objects, id)!;

  it('turns references into the objects themselves', () => {
    expect(get('io').around).toBe(get('jupiter'));
    expect(get('jupiter').around).toBe(get('sun'));
    const juno = get('juno');
    if (juno.kind !== 'spacecraft') throw new Error('juno is a spacecraft');
    expect(juno.mission.targets).toEqual([get('jupiter')]);
    expect(juno.mission.orbits[0]!.around).toBe(get('jupiter'));
    expect(juno.mission.milestones[0]!.with).toBe(get('jupiter'));
    expect(juno.mission.milestones[1]).not.toHaveProperty('with');
  });

  it('lists what can circle each object, in the order written', () => {
    expect(get('sun').satellites.map((o) => o.id)).toEqual(['jupiter', 'psyche-asteroid']);
    expect(get('jupiter').satellites.map((o) => o.id)).toEqual(['io', 'juno']);
    expect(get('io').satellites).toEqual([]);
  });

  it('joins the look and the pictures by id', () => {
    expect(get('jupiter').look).toEqual({ map: '2k_jupiter.jpg' });
    expect(get('psyche-asteroid').look).toEqual({ color: '#8d877d' });
    expect(get('juno').look.model?.file).toBe('juno.glb');
    expect(get('sun').gallery).toEqual([]);
  });

  it('leaves the records as they were', () => {
    expect(records[2]!.around).toBe('jupiter');
    expect(records[1]).not.toHaveProperty('satellites');
  });

  it('throws on a reference to something missing', () => {
    expect(() => linkCatalogue(records.slice(1), {})).toThrow(
      "jupiter refers to sun, which isn't in the catalogue",
    );
  });

  it('finds nothing for an unknown id', () => {
    expect(findObject(objects, 'atlantis')).toBeUndefined();
  });
});

describe('aroundAt and satellitesAt', () => {
  const objects = linkCatalogue(parseObjects(valid()), {});
  const get = (id: string) => findObject(objects, id)!;
  const cruise = Date.UTC(2014, 0, 1);
  const atJupiter = Date.UTC(2020, 0, 1);

  it("gives a natural body's parent at any time", () => {
    expect(aroundAt(get('io'), cruise)).toBe(get('jupiter'));
    expect(aroundAt(get('sun'), cruise)).toBeUndefined();
  });

  it("follows a spacecraft's orbits: nothing in cruise, the planet while orbiting it", () => {
    const juno = get('juno');
    expect(aroundAt(juno, cruise)).toBeUndefined();
    expect(aroundAt(juno, Date.UTC(2016, 6, 6))).toBe(get('jupiter'));
    expect(aroundAt(juno, atJupiter)).toBe(get('jupiter'));
    expect(aroundAt(juno, Date.UTC(2028, 8, 1))).toBeUndefined();
  });

  it('lists what circles an object at that instant', () => {
    expect(satellitesAt(get('jupiter'), cruise).map((o) => o.id)).toEqual(['io']);
    expect(satellitesAt(get('jupiter'), atJupiter).map((o) => o.id)).toEqual(['io', 'juno']);
  });
});
