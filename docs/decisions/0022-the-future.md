# 0022. The future: flight plans, then two-body projections

- Status: Accepted (designed with the owner, built unsupervised, 2026-11-29). Amends ADR
  0003 (the live window) and 0011 (the timeline's span).
- Date: 2026-11-29

## Context

Until v0.9 the timeline ended 60 days ahead: the live window (ADR 0003, 0011). Horizons
has much more than that. An active mission's ephemeris runs as far as its team has
planned (Europa Clipper to 2034, JUICE to 2031, the Voyagers to 2100), and the owner
wants that future shown, honestly: "marked as a plan". Beyond a mission's data, the
spacecraft that still fly (the Pioneers, Ulysses, Dawn at Ceres) can be carried on by
gravity alone, a two-body projection, drawn dashed and said on the card; those destroyed
or landed are gone (`afterData: 'coasts' | 'gone'`, already in the catalogue).

## Decision

### 1. Flight plans (step 10.5, first part)

- **The timeline reaches 10 years ahead of the build** (`FUTURE_YEARS` in
  `scripts/data/fetch.ts`): the live window now runs from 1 January (or 60 days back) to
  the same date ten years on, for every body: planets, moons and small bodies (their
  ephemerides, exact) and each spacecraft (clipped to its coverage, as before).
- **It stays one request per body, one at a time**, as ADR 0002 asks: only the span of
  each request grows. Future encounters and an orbiter's periapses get their hourly
  samples as before. Measured on 2026-11-29: the run takes about 3 minutes (2 before),
  writes 637 live chunks (144 before) and about 21 MB of live data (4 before), never
  committed. A visit still loads only the years it shows.
- **Past `planFrom`, a spacecraft's positions are its flight plan**: 60 days after the
  build, where the live window used to end. The index says the date (`planFrom`, format
  4), and the card says "Plan de vuelo: puede cambiar". Before it, they're shown as
  measured, as they always were: within two months a prediction is as good as it gets,
  and the weekly build refreshes it.
- **Natural bodies are never "a plan"**: their future is an ephemeris, not an intention.

### 2. Two-body projections (step 10.5, second part)

- **A spacecraft with `afterData: coasts` whose data ends inside the span coasts on**
  from its last sample, by the gravity of one body alone (`core/two-body.ts`). 23 do
  today: the Pioneers, Ulysses, Stardust, Dawn and Akatsuki long since, and every active
  mission whose plan ends before the span does (Juno in 2028, the Mars orbiters in 2027,
  JUICE in 2031). Those with `afterData: gone` (Cassini, Galileo, Rosetta, DART,
  MESSENGER, NEAR) disappear after their data, as before.
- **Around whom:** the body whose sphere of influence the spacecraft is in at its last
  sample, `d · (μ/μ☉)^(2/5)` (Laplace's), the smallest if several: Jupiter for Juno,
  Mars for its orbiters, Ceres for Dawn, Venus for Akatsuki; the Sun for the rest. JWST,
  1.5 million km out at L2, is beyond Earth's (925,000 km): it drifts off round the Sun,
  as it would without its station-keeping.
- **Where it was left is worked out at build time** (`scripts/data/coasts.ts`): the last
  sample, minus its centre's position and velocity then, read from the data just written
  or the archive. The index carries it per spacecraft (`coast: { center, epoch, state }`,
  optional, so the format stays 4), so the browser never loads an old year to project
  from it.
- **Where it is later is worked out in the browser** (`positionAt`): the centre's
  position then, plus the two-body propagation of that state (`propagateState`, with
  universal variables, so ellipses and hyperbolas alike: the Pioneers are leaving the
  Sun, JUICE flies past Jupiter without the burn that would capture it).
- **Said and drawn as such:** the card says "Posición proyectada, sin maniobras" (and
  "proyectada" in its folded pill); in 3D its trail, or its orbit round its planet, is
  dashed. Picking one past its data no longer takes time back to its data. The 2D map
  (only a fallback, ADR 0021) doesn't show projections.
- **Principle 3 is restated** (CONTRIBUTING): we never pass a computed position off as
  measured. A projection is a computation from real data, labelled; inventing would be
  showing it as data.

## Consequences

- A visitor can follow Europa Clipper to Jupiter in 2030, JUICE to Ganymede, Lucy past
  its Trojans, each said to be a plan; the Voyagers and New Horizons keep going.
- The archive (`data/archive/`, whole past years) doesn't change: future years are live,
  refetched on every build, because plans change with every manoeuvre.
- CI's data step takes a minute longer.

- A projection ignores everything but its centre: no manoeuvres, no other planets'
  pull, no planet's flattening. Over years, Dawn's ellipse round Ceres keeps its shape
  and orientation where the real one turned; the Pioneers' paths stay right to well
  within a pixel at their distance.

## Alternatives

- **Projections in the data script, as samples:** simpler in the browser, but years of
  daily samples for 23 spacecraft in every build, for something a few lines compute.
- **Each spacecraft's centre from its `orbits` in the catalogue:** Dawn has none (it was
  never given a track round Ceres), and a centre from physics needs no upkeep.
- **Commit the planets' and moons' future years**, like the archive: stable data, no
  refetching, but about 15 MB more in git for something a build gets in a minute.
- **A coarser step in the far future** (5 days): a fifth of the size, but Hermite between
  5-day samples puts Mercury thousands of km off, enough to see beside BepiColombo.
- **Call everything after today a plan:** honest too, but the next two months were shown
  unmarked for a year without trouble, and they're refreshed weekly.
