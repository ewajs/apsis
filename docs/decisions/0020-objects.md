# 0020. One model for every object: typed records, linked once at load

- Status: Accepted (designed with the owner, built unsupervised, 2026-11-29). Replaces
  the mission catalogue of ADR 0009 since step 9.5.
- Date: 2026-11-29

## Context

Until v0.8.0 only a mission had a rich description: `data/catalogue.yaml`, with its
blurb, links, milestones and pictures. Everything else was second-class and scattered:
names in `src/i18n/bodies.ts`, radii in `src/core/bodies.ts`, textures and colours in
`src/main.ts`, Saturn's rings in a constant of their own, Horizons ids in
`scripts/data/bodies.ts`. A planet's card could only say how far it was. Going up or
down the hierarchy (Io's planet, Jupiter's moons and the spacecraft there) was worked
out case by case in `main.ts`.

## Decision

- **One hierarchy of types** (`src/core/objects.ts`): `SpaceObjectBase` (id, name,
  blurb, links, `around`) → `NaturalBody` (radius, facts, discovery) → `Star`, `Planet`,
  `Moon`, `SmallBody`; and `Spacecraft` (size in metres, its `Mission`). A discriminated
  union on `kind`, so what each kind needs is in its type: a planet has `around`, a small
  body its `class`, a spacecraft its mission.
- **One type parameter, `R`: how an object refers to another.** Written by hand
  (`ObjectRecord = AnyObject<ObjectId>`) a reference is an id; in memory
  (`SpaceObject`) it is the object itself. Both shapes come from the same interfaces, so
  they can't drift apart.
- **`ObjectId` is a branded string** that only the validator makes. A function that
  takes an `ObjectId` can't be handed a typo; ids from outside (the address bar) go
  through `findObject`.
- **Hand-written YAML, one file per group** (`data/objects/stars.yaml`, `planets.yaml`;
  moons, small bodies and spacecraft later), bilingual like the catalogue (ADR 0006,
  0009). `parseObjects` checks them all together: every reference names an object, no
  loops up the `around` chain, no unknown keys (a typo would vanish unread), and each
  kind's own fields. It runs in `npm run data`, which writes `public/data/objects.json`,
  and again in the browser at load (cheap, and the only way to get `ObjectId`s).
- **Linked once at load** (`linkCatalogue`, pure): each reference becomes the object,
  each object lists its `satellites` (what can circle it: moons, small bodies, spacecraft
  that orbit it or are fixed to it), and what is generated elsewhere joins by id: the
  texture or colour, the shape, the model, the pictures. Linking is cheap, so the app
  links again when a generated index arrives instead of patching objects.
- **Time-dependent relations are functions, not fields:** `aroundAt(o, t)` (a
  spacecraft's parent changes with its orbits) and `satellitesAt(o, t)`.
- **Contract first, on the Sun and the planets** (step 9.1), then moons, small bodies
  and spacecraft (step 9.5), which took `data/catalogue.yaml`'s place. Names, radii,
  rings, the mission card and the in-between bridges are gone.
- **Refined in 9.5** (unsupervised): a spacecraft has no `size` of its own: its model
  measures it (`look.model`, `npm run models`), and writing it by hand would duplicate
  that. Its `mission` gains `positions` (`{ horizons, coverage }` or `{ celestrak }`) and
  keeps `target` as words for its card beside `targets`, the objects it visits.

## Alternatives

- **Classes with inheritance** (`class Planet extends NaturalBody`): methods on the
  data, but plain data parses, serialises and tests more simply, and a union on `kind`
  gives TypeScript the same checks.
- **Ids everywhere, looked up when needed:** no linking step, but every use repeats the
  lookup and its missing case; the linked graph answers "what circles Jupiter" by
  reading a field.
- **One flat type with optional fields:** simpler to write, but nothing would stop a
  planet without `around` or a moon with a mission.
- **A JSON Schema and a validation library:** a dependency and a second language for
  what a hundred lines of TypeScript do, with messages we choose.
- **Keeping the mission catalogue apart:** spacecraft are objects too (the ISS circles
  Earth, Juno Jupiter); one model gives every object the same card.

## Consequences

- Facts are written text, not numbers ("9 h 56 min"): nothing computes with them, and a
  translator can phrase each one well. Numbers the app uses (radius, rings) stay numbers.
- Adding an object is a YAML entry and a PR; `npm test` checks the files.
- `npm run coverage` lists what each object still lacks (model, shape, map, pictures,
  links): the to-do for the milestone.
