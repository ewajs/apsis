/**
 * Pieces every object's data shares (ADR 0009, 0020): text in both languages, loose dates
 * and milestones. Pure.
 */

/** Text in both languages Apsis speaks (ADR 0006). */
export type Localized = { es: string; en: string };

/**
 * A date as precise as we know it: `YYYY-MM-DD`, `YYYY-MM` or `YYYY`. Plans are often
 * only known to the month or the year ("arrives in 2029").
 */
export type LooseDate = string;

/**
 * Something that happened or will happen to a mission. An `encounter` (a flyby, a
 * perihelion, an arrival) gets hourly samples for three days either side, so close
 * passes are drawn right (ADR 0011); it needs an exact day.
 */
export type Milestone = { date: LooseDate; encounter?: boolean } & Localized;

const DAY_MS = 86_400_000;

/**
 * The instant nearest `instantMs` (UTC ms) that a spacecraft has positions for: itself
 * when it's inside the `coverage` (YYYY-MM-DD), or else a day inside its nearer end, clear
 * of the last sample.
 * @example instantWithData(cassini.mission.positions.coverage, Date.UTC(2026, 0, 1)) // 2017-09-14, its last day
 */
export function instantWithData(coverage: { from: string; to: string }, instantMs: number): number {
  const from = Date.parse(`${coverage.from}T00:00Z`) + DAY_MS;
  const to = Date.parse(`${coverage.to}T00:00Z`) - DAY_MS;
  return Math.min(to, Math.max(from, instantMs));
}

/**
 * Where a loose date starts, in UTC ms: `'2029'` is 1 January 2029, `'2026-12'` is
 * 1 December 2026.
 */
export function looseDateStart(date: LooseDate): number {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

/**
 * The milestones either side of an instant: the last that has started, and the first
 * still to come. A loose date counts from its start ('2029' is past from 1 January).
 * @example milestonesAround(juno.milestones, Date.UTC(2020, 0, 1)) // { last: 2016's arrival, next: 2021's Ganymede }
 */
export function milestonesAround(
  milestones: readonly Milestone[],
  instantMs: number,
): { last?: Milestone; next?: Milestone } {
  const next = milestones.findIndex((milestone) => looseDateStart(milestone.date) > instantMs);
  const lastIndex = next === -1 ? milestones.length - 1 : next - 1;
  return {
    ...(lastIndex >= 0 && { last: milestones[lastIndex] }),
    ...(next !== -1 && { next: milestones[next] }),
  };
}
