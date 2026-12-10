# 0023. Coverage follows Horizons when its data ends sooner

- Status: Accepted (proposed to and approved by the owner, 2026-12-10). Amends ADR 0002
  (a failed fetch fails the run).
- Date: 2026-12-10

## Context

Each spacecraft's `coverage` in `data/objects/spacecraft.yaml` is copied by hand from
Horizons, and the data fetch is clipped to it. Predicted ephemerides change: in December
2026 Horizons cut MRO's from 2027-01-17 to 2027-01-04 and Mars Odyssey's from 2027-03-10
to 2027-02-23. Every request past the new end was refused ("No ephemeris for target …
after A.D. 2027-JAN-04 06:48"), so every CI run failed, nothing deployed, and each fix
found only the next shortened span, since the fetch stops at the first failure.

Horizons documents no way to ask for a target's span (its Time Spans page is a table
built by script, with no documented API). The refusal itself is the reliable answer: it
names the edge.

## Decision

- **On that refusal, and only that one, the fetch narrows the body's coverage and tries
  once more.** `coverageEdge` (`src/core/horizons.ts`) reads the edge and steps a whole
  day inside it; `narrowedOnRefusal` (`scripts/data/horizons-client.ts`) sets the
  narrower coverage on the body, so its encounters and track use it too, and repeats the
  request. Any other refusal, or a second one, still stops the run (ADR 0002).
- **CI shows it.** Each narrowing prints a `::warning::` annotation naming the body and
  both spans: the run stays green, the catalogue is updated by hand when convenient.
- **The index records the coverage as fetched** (`coverage` on a body's entry in
  `index.json`, optional, so `DATA_FORMAT` stays 4). The app (where selecting a
  spacecraft moves time to its data, and the picker's end date) and the coasts
  (ADR 0022) use it, and the catalogue's only before the index loads.
- **The catalogue's `coverage` stays**: the span asked for, at most. It is what the app
  shows first, and the only span for missions whose data never changes.

## Consequences

- No extra requests on a normal run; one more for each narrowed body.
- A narrowed span no longer fails CI, so it is noticed from the warning, not a red run.
- The built data still depends on what Horizons had when it was fetched, as before; the
  index now says which span that was.

## Alternatives

- **Ask Horizons for each span first**: no documented way, and probing with out-of-range
  requests would add two per spacecraft on every run, against ADR 0002's one-at-a-time
  politeness, to learn what the refusal already says.
- **Keep fixing the catalogue by hand**: what happened in December, one red run per
  shortened span.
