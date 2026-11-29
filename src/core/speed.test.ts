import { describe, expect, it } from 'vitest';
import { SPEEDS } from './playback.ts';
import { DETENTS, PAUSE_ZONE, positionOf, rateAt, stepRate, suggestedRate } from './speed.ts';

const HOUR = 3_600;
const DAY = 86_400;

describe('the speed slider', () => {
  it('pauses in the middle', () => {
    expect(rateAt(0)).toBe(0);
    expect(rateAt(PAUSE_ZONE / 2)).toBe(0);
    expect(rateAt(-PAUSE_ZONE * 0.99)).toBe(0);
  });

  it('runs from real time beside the pause to a year a second at each end', () => {
    expect(rateAt(PAUSE_ZONE + 0.001)).toBe(1);
    expect(rateAt(1)).toBe(SPEEDS.year);
    expect(rateAt(-1)).toBe(-SPEEDS.year);
  });

  it('puts every detent where its rate takes it, both ways', () => {
    for (const rate of DETENTS) {
      expect(rateAt(positionOf(rate))).toBe(rate);
      expect(rateAt(positionOf(-rate))).toBe(-rate);
    }
  });

  it('snaps to a detent close by, and leaves the speeds between reachable', () => {
    const day = positionOf(SPEEDS.day);
    expect(rateAt(day + 0.02)).toBe(SPEEDS.day);
    expect(rateAt(day - 0.02)).toBe(SPEEDS.day);
    // Halfway between an hour and a day (in log): about five hours a second.
    const between = (positionOf(SPEEDS.hour) + day) / 2;
    expect(rateAt(between)).toBeCloseTo(Math.sqrt(SPEEDS.hour * SPEEDS.day), 0);
  });

  it('is logarithmic: equal steps multiply the rate by equal factors', () => {
    const [a, b, c] = [0.3, 0.4, 0.5].map((side) => rateAt(PAUSE_ZONE + (1 - PAUSE_ZONE) * side));
    expect(b! / a!).toBeCloseTo(c! / b!, 6);
  });

  it('keeps rates it has no room for at its ends', () => {
    expect(positionOf(0.5)).toBe(positionOf(1));
    expect(positionOf(-10 * SPEEDS.year)).toBe(-1);
  });

  it('steps from detent to detent across the pause', () => {
    expect(stepRate(0, 1)).toBe(1);
    expect(stepRate(1, -1)).toBe(0);
    expect(stepRate(0, -1)).toBe(-1);
    expect(stepRate(SPEEDS.day, 1)).toBe(SPEEDS.week);
    expect(stepRate(5 * HOUR, 1)).toBe(DAY);
    expect(stepRate(5 * HOUR, -1)).toBe(HOUR);
    expect(stepRate(SPEEDS.year, 1)).toBe(SPEEDS.year);
    expect(stepRate(-SPEEDS.year, -1)).toBe(-SPEEDS.year);
  });
});

describe('the speed play starts at', () => {
  it('takes about ten seconds per round of the focus, rounded down to a detent', () => {
    // The ISS, 92 minutes: a minute a second (a round in 92 s).
    expect(suggestedRate(92 * 60)).toBe(SPEEDS.minute);
    // Io, 42.5 hours: an hour a second.
    expect(suggestedRate(42.5 * HOUR)).toBe(SPEEDS.hour);
    // Mercury, 88 days (the overview): a week a second.
    expect(suggestedRate(88 * DAY)).toBe(SPEEDS.week);
    // The Moon, 27.3 days: a day a second.
    expect(suggestedRate(27.3 * DAY)).toBe(SPEEDS.day);
    // Earth: a month a second; Jupiter and beyond: a year.
    expect(suggestedRate(365.25 * DAY)).toBe(SPEEDS.month);
    expect(suggestedRate(11.86 * 365.25 * DAY)).toBe(SPEEDS.year);
  });

  it('never goes below real time, and is the fastest with no period', () => {
    expect(suggestedRate(5)).toBe(SPEEDS.realTime);
    expect(suggestedRate(null)).toBe(SPEEDS.year);
    expect(suggestedRate(-1)).toBe(SPEEDS.year);
  });
});
