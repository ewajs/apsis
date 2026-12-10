/**
 * Talking to Horizons from the data scripts: one request at a time, a generic
 * User-Agent, retries with backoff on 500/503 and network errors (ADR 0002).
 */
import { assertValidSamples, mergeSamples, type Sample } from '../../src/core/ephemeris.ts';
import { periapsisTimes, type ElementSample } from '../../src/core/elements.ts';
import {
  coverageEdge,
  elementSeriesQuery,
  HORIZONS_API,
  HorizonsError,
  parseElementSeries,
  parseVectors,
  vectorsQuery,
} from '../../src/core/horizons.ts';
import type { Body } from './bodies.ts';

/** Attempts per request, and the wait before the second (doubled each time). */
const ATTEMPTS = 4;
const FIRST_RETRY_MS = 2_000;
// Generic and honest: what the client is and where it lives, nothing about who runs it.
const USER_AGENT = 'apsis-data (+https://github.com/ewajs/apsis)';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** GETs a Horizons URL as JSON, retrying what might fix itself. */
export async function fetchJson(url: string): Promise<unknown> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
      // 500 and 503 mean Horizons is busy or down: worth another try. Anything else
      // that isn't OK (400 bad request, 405) won't fix itself.
      if (response.ok) return await response.json();
      if (response.status !== 500 && response.status !== 503) {
        throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200)}`);
      }
      if (attempt >= ATTEMPTS) throw new Error(`HTTP ${response.status} after ${attempt} attempts`);
    } catch (error) {
      // Network errors (fetch rejects with TypeError) are retried too.
      if (!(error instanceof TypeError) || attempt >= ATTEMPTS) throw error;
    }
    await sleep(FIRST_RETRY_MS * 2 ** (attempt - 1));
  }
}

/**
 * Runs `request` once more when Horizons refuses it because the body's data now ends
 * sooner, or starts later, than its `coverage` in the catalogue: the coverage is narrowed
 * to the whole days Horizons has, so this and every later request for the body use it,
 * and CI shows a warning to update the catalogue. Any other refusal, or a second one,
 * stops the run (ADR 0002).
 */
async function narrowedOnRefusal<T>(body: Body, request: () => Promise<T>): Promise<T> {
  try {
    return await request();
  } catch (error) {
    const edge = error instanceof HorizonsError ? coverageEdge(error.message) : undefined;
    const coverage = body.coverage;
    if (!edge || !coverage) throw error;
    const narrowed = { ...coverage, ...edge };
    if (narrowed.from <= coverage.from && narrowed.to >= coverage.to) throw error;
    // A GitHub Actions annotation: the run goes on, but the change shows on its page.
    console.warn(
      `::warning::${body.id}: Horizons covers ${narrowed.from} to ${narrowed.to}, not ` +
        `${coverage.from} to ${coverage.to}; fetched the narrower span. Update its coverage ` +
        `in data/objects/spacecraft.yaml.`,
    );
    // A new object: the catalogue's record shares the old one.
    body.coverage = narrowed;
    return request();
  }
}

/**
 * A body's validated samples from `start` to `stop` (calendar dates, TDB), clipped to
 * its coverage: none when the span is outside it.
 */
export async function fetchSamples(
  body: Body,
  start: string,
  stop: string,
  step: string,
): Promise<Sample[]> {
  return narrowedOnRefusal(body, async () => {
    let [from, to] = [start, stop];
    if (body.coverage) {
      if (body.coverage.from > from) from = body.coverage.from;
      if (body.coverage.to < to) to = body.coverage.to;
    }
    if (from >= to) return [];
    const query = vectorsQuery({ horizonsId: body.horizonsId, start: from, stop: to, step });
    const samples = parseVectors(await fetchJson(`${HORIZONS_API}?${new URLSearchParams(query)}`));
    assertValidSamples(samples, body.id);
    return samples;
  });
}

/**
 * A body's orbital elements around its parent from `start` to `stop` (calendar dates,
 * TDB), daily, clipped to its coverage (ADR 0015): none when the span is outside it.
 */
export async function fetchTrack(
  body: Body,
  start: string,
  stop: string,
): Promise<ElementSample[]> {
  const track = body.track;
  if (!track) return [];
  const daily = await narrowedOnRefusal(body, async () => {
    let [from, to] = [start, stop];
    // Clipped to the coverage, and to the track's own dates (an orbiter at its planet).
    for (const span of [body.coverage, track]) {
      if (span?.from && span.from > from) from = span.from;
      if (span?.to && span.to < to) to = span.to;
    }
    if (from >= to) return undefined;
    const query = elementSeriesQuery({
      horizonsId: body.horizonsId,
      start: from,
      stop: to,
      step: track.step ?? '1d',
      center: track.centerCode,
    });
    // Only closed orbits: on the day of an arrival the path can still be hyperbolic.
    const samples = parseElementSeries(
      await fetchJson(`${HORIZONS_API}?${new URLSearchParams(query)}`),
    ).filter(([, a, e]) => e < 1 && a > 0);
    return { samples, from, to };
  });
  if (!daily) return [];
  // An orbiter whips past its planet at periapsis: hourly samples around each pass.
  const merged =
    body.kind === 'spacecraft'
      ? await withPeriapses(body, daily.samples, daily.from, daily.to)
      : daily.samples;
  merged.forEach((sample, i) => {
    if (!sample.every(Number.isFinite) || (i > 0 && sample[0] <= merged[i - 1]![0])) {
      throw new Error(`${body.id}: track sample ${i} is not in order or not finite`);
    }
  });
  return merged;
}

/** Hours either side of an orbiter's periapsis sampled hourly (ADR 0015). */
export const PERIAPSIS_HOURS = 12;
/** Only orbits longer than this (two days, in seconds) get hourly periapsis samples. */
const PERIAPSIS_MIN_PERIOD_S = 2 * 86_400;

/**
 * An orbiter's daily samples with hourly ones around each periapsis between `start` and
 * `stop`: daily elements put Juno 6,000 km off near Jupiter's cloud tops, where it
 * passes 4,000 km up.
 */
async function withPeriapses(
  body: Body,
  daily: ElementSample[],
  start: string,
  stop: string,
): Promise<ElementSample[]> {
  const horizonsTime = (tdb: number) =>
    new Date(Date.UTC(2000, 0, 1, 12) + tdb * 1000).toISOString().slice(0, 16).replace('T', ' ');
  const [from, to] = [Date.parse(`${start}T00:00Z`), Date.parse(`${stop}T00:00Z`)];
  // Only long, eccentric orbits need it: a two-hour orbit (a Mars orbiter) would mean a
  // dozen extra requests a day, and its daily elements are already close.
  const [first] = daily;
  if (!first || 360 / first[7] < PERIAPSIS_MIN_PERIOD_S) return daily;
  let samples = daily;
  for (const periapsis of periapsisTimes(daily)) {
    const ms = Date.UTC(2000, 0, 1, 12) + periapsis * 1000;
    if (ms < from || ms > to) continue;
    const span = PERIAPSIS_HOURS * 3600;
    const query = elementSeriesQuery({
      horizonsId: body.horizonsId,
      start: horizonsTime(periapsis - span),
      stop: horizonsTime(periapsis + span),
      step: '1h',
      center: body.track!.centerCode,
    });
    const fine = parseElementSeries(
      await fetchJson(`${HORIZONS_API}?${new URLSearchParams(query)}`),
    ).filter(([, a, e]) => e < 1 && a > 0);
    samples = mergeSamples(samples, fine);
  }
  return samples;
}

/** Days either side of an encounter sampled finely, and how finely. */
export const ENCOUNTER_DAYS = 3;
export const ENCOUNTER_STEP = '1h';

const DAY_MS = 86_400_000;
const shiftDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/**
 * A body's samples at `step`, with hourly samples for `ENCOUNTER_DAYS` either side of
 * each of its encounters that falls in the span (ADR 0011). Clipped like `fetchSamples`.
 */
export async function fetchWithEncounters(
  body: Body,
  start: string,
  stop: string,
  step: string,
): Promise<Sample[]> {
  let samples = await fetchSamples(body, start, stop, step);
  for (const day of body.encounters ?? []) {
    const from = shiftDays(day, -ENCOUNTER_DAYS);
    const to = shiftDays(day, ENCOUNTER_DAYS);
    if (to <= start || from >= stop) continue;
    const fine = await fetchSamples(
      body,
      from < start ? start : from,
      to > stop ? stop : to,
      ENCOUNTER_STEP,
    );
    samples = mergeSamples(samples, fine);
  }
  if (samples.length > 0) assertValidSamples(samples, body.id);
  return samples;
}
