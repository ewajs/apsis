# Close-ups

Select a planet and the 3D camera flies to it (see [selection.md](selection.md)); from
step 7.2 its moons are there too, on their orbits, at their positions for the shown
instant. The data behind them is ADR 0015.

| Jupiter and the Galilean moons  | Saturn and Titan              | Earth and the Moon          |
| ------------------------------- | ----------------------------- | --------------------------- |
| ![Jupiter](closeup-jupiter.png) | ![Saturn](closeup-saturn.png) | ![Earth](closeup-earth.png) |

## Where a moon is

A moon has no heliocentric positions in the data, only a **track**: its orbital
elements around its planet, one sample a day, from Horizons (`ELEMENTS` with the planet's
centre as the origin). `core/elements.ts` carries the moon along each day's ellipse to
the instant (Kepler's equation) and blends the two days either side; `core/positions.ts`
adds that to the planet's own position:

```ts
positionAt('io', t, world); // Jupiter's heliocentric position + Io's offset from its track
```

Against Horizons' own positions, six-hourly over two days: exact at each sample, within
325 km of Io's 422,000 km orbit in between (`elements.test.ts`). Anything with a track
uses it wherever the track covers the instant, so orbiters (Juno, step 7.4) can join the
same way.

## In the 3D view

Moons are `SceneBody`s with a `parent` and a `localOrbit`:

- **placed** by `place(t)` (`positionAt`), like every other body now;
- **drawn** at least 4 px across (planets 7, the Sun 12), at true size close up;
- **turned** so the same face looks at their planet, as tidally locked moons do;
- **orbits** from the day's elements (`sampleOrbit`), around the planet's position,
  through the moon (`orbitPathThrough`, as for planets);
- **hidden** with their orbits while they're drawn as markers (enlarged to be seen)
  within 8 px of their planet's disc on screen (`moonCrowds`, `#hideCrowdedMoons`):
  from across the solar system they'd only crowd it. A moon at its true size is never
  hidden this way: in front of its planet it shows, behind it the planet hides it. Nor
  is the moon in view (until v0.7.3, Io vanished with Jupiter behind it).

The 2D map and the AR tabletop leave moons out: at their scale a moon sits on its
planet.

## The card

A moon's card reads "Luna de Júpiter", with its distances and speed; its velocity comes
from two positions a minute apart (`velocityAt`). Any position from a track carries a
note: "Posición calculada a partir de elementos orbitales diarios de JPL Horizons".

## Orbiters

While a spacecraft circles a planet it has a track there too (7.4): Juno around
Jupiter from 2016, Cassini around Saturn 2004–2017, Galileo around Jupiter 1995–2003,
BepiColombo around Mercury from 21 November 2026. The catalogue says when
(`orbiting: { body, from, to? }`, the day after orbit insertion, when the orbit is
closed), and the fetch keeps only closed-orbit samples.

At periapsis an orbiter moves fastest: daily elements put Juno 6,000 km off near
Jupiter's cloud tops, where it passes 4,000 km up. So each daily sample predicts the next
periapsis (`periapsisTimes`: `t + (360° − M)/n`) and the fetch adds hourly elements for
12 hours either side (`PERIAPSIS_HOURS`), merged in like an encounter's hourly states.
Measured across a perijove against Horizons, hourly: a median of 2 km, at most 540 km
(just outside the hourly window, when Juno is already 100,000 km out).

In 3D, while the track covers the instant, the spacecraft draws its current orbit around
the planet in its own colour, and its 30-day heliocentric trail (a jagged polygon of
daily points around a planet) steps aside. Its card carries the "calculada" note.

Around Mars (7.5): Mars Reconnaissance Orbiter, MAVEN (until it fell silent on 6 December
2025), Mars Express, ExoMars TGO, Mars Odyssey and Hope, each from the day after its
orbit insertion. Their two-hour orbits get no hourly periapsis samples (only orbits
longer than two days do): a dozen extra requests a day for each, while their daily
elements are already close. Tianwen-1 is left out: Horizons has only its cruise.

Around Mercury and Venus (8.1): MESSENGER from 19 March 2011 until it struck Mercury on
30 April 2015 (12-hour, then 8-hour orbits: no periapsis samples), and Akatsuki from
8 December 2015 until its last tracking on 26 April 2024 (orbits of about ten days, so
hourly elements around each periapsis).

Dawn (Vesta, Ceres) and Rosetta (67P) are deferred: Horizons gives no orbital elements
around small bodies ("required masses not defined").

## Small bodies

Where missions went: the dwarf planets Pluto and Ceres, the asteroids Vesta, Psyche and
Didymos, comet 67P/Churyumov–Gerasimenko and the Kuiper belt object Arrokoth (7.3); the
near-Earth asteroids Bennu, Ryugu and Apophis (8.1), where OSIRIS-REx and Hayabusa2
went and OSIRIS-APEX is going. Each
has a track around the Sun (`center: 'sun'`) sampled every 10 days, enough for their
slow ellipses; 67P's Horizons ID is `DES=1000012;CAP;`, the orbit solution of its closest
apparition. Moons and small bodies have only a track: the scripts fetch no heliocentric
states for them (`TRACK_ONLY`).

They're drawn at least 5 px across, with their orbits around the Sun (fainter on the
map), Pluto, Ceres, Vesta and Bennu with their maps, the rest in a plain rock colour. Vesta,
Didymos, Bennu, Ryugu, Apophis, 67P and Arrokoth, like Phobos, take their real shapes up close (below). The picker lists them in a group of their own, and each
card says what it is ("Planeta enano", "Cometa"…).

## The moons

The Moon; Amalthea, Io, Europa, Ganymede and Callisto; Mimas, Enceladus, Tethys, Dione,
Rhea, Titan, Hyperion, Iapetus and Phoebe; Miranda, Ariel, Umbriel, Titania and Oberon;
Phobos and Deimos; Triton and Proteus; Charon, Nix and Hydra, around Pluto (step 8.1 added
sixteen: Saturn's seven besides Enceladus and Titan, Uranus's five, Amalthea, Proteus, Nix
and Hydra).
Archived from 1972, so the Pioneers' and Voyagers' flybys
show the moons they saw.

Their maps (and the small bodies', for step 7.3) are in `public/textures/bodies/`, with
their sources in `CREDITS.md`: the Moon from Solar System Scope, the rest from USGS
mosaics of Voyager, Galileo, Cassini, Dawn and New Horizons images, public domain;
Mimas and Iapetus from Cassini maps on NASA's Photojournal (Iapetus in its published
enhanced colour); Uranus's five from the USGS/JPL Voyager mosaics in NASA's 3D resources,
their unimaged northern halves filled. Hyperion, Phoebe, Amalthea, Proteus, Nix and Hydra
have no global map: a plain colour each.
Unimaged areas are filled with the surface's average colour; Titan's is its
near-infrared surface map tinted to its haze, not its true colour. They're never
precached: the service worker keeps each one once a close-up has shown it.

## Around Earth

The ISS, Hubble and Tiangong (7.6, ADR 0016) come from CelesTrak, not Horizons: the
catalogue gives `celestrak: 25544` (the satellite's catalogue number) and `horizons: null`.
`npm run data` fetches each one's latest orbital elements (`scripts/data/celestrak.ts`,
validated by `parseGp`) and puts them in `index.json`; `positionAt` carries them to the
instant (`core/earth-orbit.ts`: an ellipse that Earth's bulge turns, rotated into the
ecliptic) and adds Earth's position, within three days of the data (`SATELLITE_DAYS`).

The card gives the height above Earth, the speed relative to Earth and the time a turn
takes, with the note "Órbita aproximada, calculada con datos de CelesTrak del…". Picked
in 3D, a satellite is framed with Earth (`framedByParent`), with its ellipse around it
(`elementsFromState`, from its position and velocity); played or dragged past its few
days, the view holds beside Earth until time comes back
([scene.md](scene.md#when-the-focus-has-no-position)). The map and the tabletop leave
satellites out.

## Real shapes

Phobos, Deimos, Hyperion, Phoebe, Vesta, Didymos, Bennu, Ryugu, Apophis, comet 67P and
Arrokoth aren't round.
Up close they take the shape models their missions published, as do Amalthea and Proteus
(P. Stooke's, from Voyager and Galileo images); Psyche, Nix and Hydra take approximate
ones of ours, built by `npm run shapes` from `data/shapes.yaml` into
`public/models/bodies/` (with an index the app reads, `core/shapes.ts`):

| Body     | Shape model                                 | Credit                                       | Licence          | Triangles     |
| -------- | ------------------------------------------- | -------------------------------------------- | ---------------- | ------------- |
| Phobos   | Gaskell, PDS Small Bodies Node              | R. W. Gaskell, NASA Planetary Data System    | Public domain    | 3.1 M → 200 k |
| Deimos   | Thomas, among Mars Express's SPICE kernels  | P. C. Thomas; ESA SPICE Service, MEX team    | CC BY-NC 3.0 IGO | 5 k           |
| Vesta    | Dawn, PDS Small Bodies Node                 | NASA/JPL-Caltech/UCLA/MPS/DLR/IDA, NASA PDS  | Public domain    | 197 k         |
| 67P      | Rosetta OSIRIS SHAP2, PDS Small Bodies Node | ESA/Rosetta/MPS for OSIRIS Team (…/DASP/IDA) | CC BY-SA 3.0 IGO | 1.3 M → 200 k |
| Arrokoth | New Horizons, Porter et al. 2024, PDS       | NASA/JHUAPL/SwRI, NASA PDS                   | Public domain    | 41 k          |
| Didymos  | DART (SPC), among Hera's SPICE kernels      | NASA/JHUAPL (DART); ESA SPICE Service, Hera  | CC BY-NC 3.0 IGO | 3.1 M → 200 k |
| Bennu    | OSIRIS-REx (SPC), PDS Small Bodies Node     | NASA/Goddard/U. of Arizona, NASA PDS         | Public domain    | 197 k         |
| Ryugu    | Hayabusa2 (SfM), Watanabe et al. 2019       | ISAS/JAXA, DARTS                             | ISAS Data Policy | 197 k         |
| Apophis  | JPL radar shape, PDS Small Bodies Node      | NASA/JPL-Caltech, NASA PDS                   | Public domain    | 4 k           |
| Psyche   | ours, approximate (Shepard et al. 2021)     | Apsis                                        | MIT              | 82 k          |
| Hyperion | Thomas (Cassini), PDS Small Bodies Node     | P. C. Thomas, NASA PDS                       | Public domain    | 29 k          |
| Phoebe   | Gaskell (Cassini), PDS Small Bodies Node    | R. W. Gaskell, NASA PDS                      | Public domain    | 3.1 M → 200 k |
| Amalthea | Stooke's radius grid (west longitudes), PDS | P. Stooke, NASA PDS                          | Public domain    | 5 k           |
| Proteus  | Stooke's radius grid (west longitudes), PDS | P. Stooke, NASA PDS                          | Public domain    | 5 k           |
| Nix      | ours, approximate (Weaver et al. 2016)      | Apsis                                        | MIT              | 82 k          |
| Hydra    | ours, approximate (Weaver et al. 2016)      | Apsis                                        | MIT              | 82 k          |

The script simplifies each to at most 200,000 triangles (Meshopt), divides by the body's
mean radius and turns it into the frame of three's unit sphere, with the sphere's own
texture coordinates and smooth normals (`scripts/models/shape-uv.ts`, tested against
`SphereGeometry`). So the scene swaps the sphere's geometry for the shape and nothing
else changes: the same map (Phobos, Vesta), the same turning, facing the planet for a
moon. It does so once the body is at its true size and at least 16 px across
(`#showShape`, `scene/body-shapes.ts`); each file is 0.04–1.7 MB. The card credits the
shape ("Forma 3D: …").

A shape comes one of three ways (`data/shapes.yaml`):

- **Downloaded** from its `url`, once, into `.cache/shapes/<id>.obj` (or `.tab`).
- **Put there by hand**, under that name, where the archive turns scripts away (the PDS
  Small Bodies Node's `sbnarchive` sits behind a browser check): the script stops and
  says where to put it if it's missing. Apophis's OBJ came that way, and Amalthea's and
  Proteus's radius grids. Besides OBJ the
  script reads P. Stooke's radius grids (`.tab`: `longitude latitude radius` every 5°;
  `parseRadiusGrid`), whose `longitudes` count east or west.
- **Ours, approximate** (`blender: true`), where no shape was published: a Blender script
  (`scripts/models/blender/<id>.py`) builds an ellipsoid of the body's published
  dimensions, lumpy, dented where its images show basins and craters (`rock` in
  `blender/parts.py`), and writes it as OBJ in km. The card says so ("Forma 3D
  aproximada, hecha para Apsis"); `page` names the work its dimensions come from.

Psyche's is ours until NASA's Psyche maps it (2029). Ryugu's comes from JAXA's DARTS,
under the ISAS data policy (free use, ISAS/JAXA credited). Dimorphos's model sits beside
Didymos's in Hera's kernels (`g_00243mm_spc_obj_dimo_0000n00000_v004.obj`), for when the moon
is a body of its own.
