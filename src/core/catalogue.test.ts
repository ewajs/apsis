import { describe, expect, it } from 'vitest';
import { instantWithData, looseDateStart, milestonesAround } from './catalogue.ts';

describe('instantWithData', () => {
  const cassini = { from: '1997-10-16', to: '2017-09-15' };

  it('keeps an instant the mission has data for', () => {
    const instant = Date.UTC(2004, 6, 1, 3, 12);
    expect(instantWithData(cassini, instant)).toBe(instant);
  });

  it('moves an instant after the end to a day before it, and one before launch to a day after', () => {
    expect(instantWithData(cassini, Date.UTC(2026, 10, 23))).toBe(Date.UTC(2017, 8, 14));
    expect(instantWithData(cassini, Date.UTC(1990, 0, 1))).toBe(Date.UTC(1997, 9, 17));
  });
});

describe('milestones around an instant', () => {
  const milestones = [
    { date: '2016-07-05', es: 'Llega', en: 'Arrives' },
    { date: '2026-12', es: 'Algo', en: 'Something' },
    { date: '2029', es: 'Otra', en: 'Another' },
  ];

  it('reads loose dates from their start', () => {
    expect(looseDateStart('2029')).toBe(Date.UTC(2029, 0, 1));
    expect(looseDateStart('2026-12')).toBe(Date.UTC(2026, 11, 1));
    expect(looseDateStart('2016-07-05')).toBe(Date.UTC(2016, 6, 5));
  });

  it('finds the last and the next', () => {
    expect(milestonesAround(milestones, Date.UTC(2020, 0, 1))).toEqual({
      last: milestones[0],
      next: milestones[1],
    });
    expect(milestonesAround(milestones, Date.UTC(2010, 0, 1))).toEqual({ next: milestones[0] });
    expect(milestonesAround(milestones, Date.UTC(2030, 0, 1))).toEqual({ last: milestones[2] });
    // A day's milestone has started from its midnight.
    expect(milestonesAround(milestones, Date.UTC(2016, 6, 5)).last).toBe(milestones[0]);
    expect(milestonesAround([], 0)).toEqual({});
  });
});
