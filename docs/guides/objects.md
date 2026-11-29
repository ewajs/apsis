# Objects

Everything Apsis shows is an **object**: the Sun, the planets, their moons and the small
bodies (dwarf planets, asteroids, comets); spacecraft join in step 9.5. Code: `src/core/objects.ts` (the types, the
validator, the linking), `data/objects/*.yaml` (the objects), `scripts/data/objects.ts`
(reads them), `src/data/load.ts` (loads them), `src/main.ts` (links them). Decision: ADR 0020.

## From YAML to a graph

```
data/objects/*.yaml ─► parseObjects ─► objects.json ─► parseObjects ─► linkCatalogue ─► SpaceObject
   (by hand)         (npm run data)                    (in the browser)  (+ look, pictures)
```

1. **Written** as `ObjectRecord`s, one file per group, references by id:

   ```yaml
   - id: jupiter
     kind: planet
     around: sun
     name: { es: Júpiter, en: Jupiter }
     size: { radiusKm: 69911 }
   ```

2. **Checked** by `parseObjects`, all files together, so a moon in `moons.yaml` can go
   around a planet in `planets.yaml`. It collects every problem before throwing, each
   with its place ("io: around is "jupyter", which is no object's id").
3. **Written out** by `npm run data` as `public/data/objects.json`, beside
   `catalogue.json`; loaded with it by `loadCatalogue` and checked again.
4. **Linked** by `linkCatalogue(records, generated)`: `jupiter.around` is now the Sun
   itself, `sun.satellites` lists the planets, and each object's `look` (texture,
   colour, shape, model) and `gallery` are joined by id. `main.ts` links again when
   the models' or shapes' index arrives.

## Two TypeScript ideas the model leans on

**A type parameter for references.** Every interface takes `R`, the type of a
reference to another object:

```ts
interface Moon<R> extends NaturalBody<R> { kind: 'moon'; around: R }
type ObjectRecord = AnyObject<ObjectId>; // around: 'jupiter'
type SpaceObject = … AnyObject<SpaceObject> … // around: the Jupiter object
```

One definition gives both shapes, so the YAML's and the app's can't drift apart.

**A branded id.** `ObjectId` is a `string` with a made-up property TypeScript tracks
but JavaScript never sees:

```ts
type ObjectId = string & { readonly __brand: 'ObjectId' };
```

A plain string isn't one, so `objects.get('jupyter')` doesn't type-check. Only
`parseObjects` makes them (with a cast, after checking); ids from outside, like `?focus=`
in the address, go through `findObject(objects, id)`.

## Up and down, at an instant

What something circles can change: Juno cruised around the Sun, then orbits Jupiter
from 6 July 2016. So the time-dependent relations are functions of an instant (UTC ms):

- `aroundAt(object, t)`: a natural body's `around`, always; a spacecraft's planet while
  one of its `mission.orbits` covers `t`, else what it's fixed to (Earth, for the ISS),
  else nothing (in cruise).
- `satellitesAt(object, t)`: its `satellites` whose `aroundAt` is it.

## The card

| Jupiter, on a desktop                      | Saturn, on a phone (after "Más")        |
| ------------------------------------------ | --------------------------------------- |
| ![Jupiter's card](object-card-desktop.png) | ![Saturn's card](object-card-phone.png) |

One card for every object (step 9.2; all but spacecraft so far): `cardView(object,
t, { lang, position, unmodelled })` in `core/card.ts` works out, purely, what it says;
`ui/object-card.ts` only lays it out and formats the numbers.

- **Where it is now** (`live`): the distances, the signal time and the speed, from the
  same `factsAt` as the mission card; the Sun's from Earth only, Earth's from the Sun
  only. `null` with no position at the instant.
- **What it is:** the blurb, the radius, the facts as written, the discovery.
- **Up** (`aroundAt`): what it circles now. Something around the Sun goes up to the
  whole solar system (the overview, ADR 0019), not to the Sun's card; the Sun has no up.
- **Down** (`satellitesAt`), grouped by kind: the Sun's planets and small bodies; a
  planet's moons and the spacecraft orbiting it now, each a button that selects it.
  Spacecraft aren't on the model yet, so `main.ts` hands them in as `unmodelled` (what
  each circles, and an orbiter's dates from the catalogue's `orbiting`): Jupiter lists
  Juno from 2016, Galileo only until 2003. The bridge goes in step 9.5.
- For a moon or a small body, what it is ("Luna de Júpiter", "Planeta enano"), whether its
  position is computed from daily orbital elements, and its real shape's credit.
- **Pictures** (`gallery`, [gallery.md](gallery.md)) and **links** for the language
  showing: Wikipedia in it, and the agency's page.

On a phone the card stays short, the numbers only, with the rest behind "Más sobre
Júpiter". Its look is the mission card's (`ui/card-styles.ts`, shared).

## Adding or changing an object

1. Edit the group's file in `data/objects/`. Text in Spanish (Rioplatense, voseo) and
   English. Facts are written text (`value: { es: 9 h 56 min, en: 9 h 56 min }`), from one
   official source per file, named in its header; a PR that changes them links it.
2. Links: Wikipedia in each language (`lang: es`, `lang: en`) and the agency's page
   (no `lang`: both).
3. `npm test` checks the files (`scripts/data/objects.test.ts`); `npm run data` builds
   them, with the rest of the data.

## What's missing

`npm run coverage` (`scripts/coverage/`) lists everything Apsis shows with what it still
lacks: an entry on the model, its look (a spacecraft's 3D model; the Sun's or a planet's
map; a moon's or small body's map or real shape, a plain colour not counting), pictures,
Wikipedia in each language. It reads the objects, the catalogue, the bodies the data
script fetches and the generated indexes; `gaps` in `report.ts` holds the rules. The
milestone's to-do, until it says `✓` everywhere.

## Where things still live

Until step 9.5, spacecraft aren't objects: they keep the mission card, and their missions
are in `data/catalogue.yaml` (ADR 0009); textures and colours in `core/looks.ts`; Horizons ids, for
every body, in `scripts/data/bodies.ts`.
