# Spacecraft models

Up close, each spacecraft is a 3D model at true size instead of a marker (ADR 0013).
Code: `scripts/models/` (the pipeline), `data/models.yaml` (what to build),
`public/models/` (what it built), `src/core/models.ts` (the index), `src/core/attitude.ts`
(the pose), `src/scene/craft-models.ts` and `solar-scene.ts` (drawing them).

## Building them

`npm run models` (or `-- --id juno` for one) reads `data/models.yaml`. Each entry is
either a model from elsewhere (`url`, `page`, `credit`, `licence`; or `parts`, see below)
or ours, `blender: true`, built in Blender by `scripts/models/blender/<id>.py` (see "Our
own"). For each one it:

1. **loads it:** downloads it once into `.cache/models/`, or runs our Blender script
   headless (it writes a GLB already in the body frame);
2. **puts it in the body frame:** turned by the entry's `rotate` (degrees about x, y, z)
   so +Z runs along the high-gain antenna and +Y along the solar arrays, centred, and
   scaled so its largest dimension is `lengthM`;
3. **compresses it:** duplicates merged, unused data pruned, vertices welded, reordered,
   quantised and Meshopt-encoded;
4. writes `public/models/<id>.glb` and adds it to `index.json`, which `parseModelIndex`
   checks.

The outputs are committed. To add a spacecraft: find a free model (or write a builder
in Blender), add its entry, run the script, and check it:

- **Its axes:** with `npm run dev`, open `/apsis/scripts/models/preview.html?id=<id>`. It
  shows the built model from four sides with the body frame's axes (+X red, +Y green,
  +Z blue). The antenna should face +Z and the arrays run along +Y; adjust `rotate`
  until they do. Spacecraft that fly with a shield to the Sun (Parker, James Webb) put
  the shield on +Z and say `pointing: sun`.
- **Its pose in AR:** the AR copies stand antenna-up; one whose interesting side would
  face the floor says `arUp: -z` (James Webb: its mirror up, not its sunshield). Look
  at the 1 m copy from a standing person's eye before committing.
- **Its colours:** a source with placeholder colours (Galileo's "black" bus is blue)
  takes ours, by material name: `materials: { 'bus:black': black }`, any material in
  `materials.ts`. Its texture, if any, goes.
- **Its look in the app,** close up, under the Sun.
- **Its part labels,** if it has them (see "Part labels" below).

A part that would dwarf the rest is left out with `keep`, a box in the file's units: only
the triangles wholly inside stay (Ulysses's 72 m wire antenna, as Mars Express's MARSIS
booms below). Twins share a source (Voyager 1 and 2, Pioneer 10 and 11), each with its own
files. MESSENGER flies with its sunshade to the Sun, so the shade is its +Z and it says
`pointing: sun`.

Heavy sources take `simplify` (the fraction of triangles to keep: Europa Clipper keeps
35% of 204,000), and `simplifyError` where seams keep the simplifier from removing much
(the ISS). Textures become WebP, at most 2048 px; the script warns above 5 MB.

## The AR copies

Beside each model the script writes `public/models/ar/<id>.glb`, for the phones' own AR
viewers (ADR 0014), and from it the 1 m copy and both USDZ files (`ar-variants.ts`; see
[ar.md](ar.md)). `npm run models:ar` (with `--id`) rebuilds only those, and the
measured sizes in `index.json`, leaving the models as they are. The USDZ step needs
[uv](https://docs.astral.sh/uv/): it runs Pixar's usd-core, pinned in
`scripts/models/pyproject.toml` and `uv.lock`, in `scripts/models/.venv`, made the first
time. The AR copy
is plain glTF, textures at most 1024 px (JPEG unless see-through),
stood antenna-up with its lowest point at floor level, at real size (`arUp: -z` stands
it the other way, for one whose +Z faces Earth from below). Over 5 MB it's
simplified, then its textures halved. `scripts/models/ar.test.ts` checks every copy is
plain and stands on the floor.

On Android the card's "En tu casa (RA)" is a link that opens Scene Viewer
(`core/ar.ts`, `sceneViewerUrl`); on an iPhone, a button that converts the AR copy to USDZ
in the page and hands it to Quick Look (`scene/ar-export.ts`).

## The models, and where they come from

Checked 2026-11-28 (5.1). NASA's models carry no copyright ("free and without
copyright"; NASA credited as the source). ESA's: its SPICE service publishes spacecraft
shapes among the missions' kernels, under CC BY-NC 3.0 IGO (credit the SPICE service and
the mission team, say what was changed, no commercial use), which a free app meets; we
take only files under a mission's `kernels/` folder, which the licence names, not its
`misc/` models. Scifleet forbids redistribution and derivative works without written
permission (ADR 0013).

ESA's kernel shapes come in pieces without materials (`parts` in `data/models.yaml`):
each part downloaded, placed where it sits on the spacecraft (wings come in their own
frames), clipped if needed (Mars Express's 40 m MARSIS booms would dwarf everything) and
given one of our materials (`materials.ts`: gold blanket, solar cells, white), turned into
a glTF document (`three-to-gltf.ts`; three's own exporter needs a browser), with
edges over 30° kept sharp.

Where each part sits comes from the mission's other kernels: its turn from the frames
kernel (`fk/*.tf`, e.g. JUICE's wings: their frame's +Z along the dish), its place from
the structures SPK (`spk/*_struct_*.bsp`, binary: each part's fixed offset from the
spacecraft is the first position of its segment). JUICE's are from `juice_v46.tf` and
`juice_struct_v22.bsp`; its wings sit in their zero position, cells toward the dish, and
its magnetometer boom deployed, away from it.

| Spacecraft     | Source                                                          | Credit                          | Size   |
| -------------- | --------------------------------------------------------------- | ------------------------------- | ------ |
| Juno           | science.nasa.gov 3D model                                       | NASA VTAD                       | 0.9 MB |
| Europa Clipper | science.nasa.gov 3D model, simplified to 35%                    | NASA VTAD                       | 4.4 MB |
| Psyche         | ours, in Blender (no clean free source)                         | Apsis                           | 0.3 MB |
| Parker         | science.nasa.gov 3D model                                       | NASA VTAD                       | 0.7 MB |
| Voyager 1      | science.nasa.gov 3D model                                       | NASA VTAD                       | 0.4 MB |
| New Horizons   | science.nasa.gov 3D model                                       | NASA VTAD                       | 0.3 MB |
| BepiColombo    | ours, in Blender (ESA's terms don't allow it)                   | Apsis                           | 0.4 MB |
| James Webb     | nasa/NASA-3D-Resources, model B                                 | NASA/Christopher R. Meaney      | 1.4 MB |
| Cassini        | science.nasa.gov 3D model                                       | NASA VTAD                       | 0.6 MB |
| Galileo        | nasa/NASA-3D-Resources, recoloured                              | NASA/JPL/Solar System Simulator | 0.2 MB |
| Rosetta        | nasa/NASA-3D-Resources                                          | NASA                            | 0.4 MB |
| Dawn           | nasa/NASA-3D-Resources, cells recoloured                        | NASA/Brian E. Kumanchik         | 0.3 MB |
| MRO            | science.nasa.gov Mars 3D resources                              | NASA                            | 0.3 MB |
| MAVEN          | science.nasa.gov Mars 3D resources                              | NASA                            | 1.0 MB |
| Mars Odyssey   | science.nasa.gov Mars 3D resources (antenna's pose approximate) | NASA                            | 0.5 MB |
| ISS            | science.nasa.gov 3D model, simplified                           | NASA                            | 5.8 MB |
| Hubble         | science.nasa.gov 3D model                                       | NASA                            | 0.6 MB |
| Voyager 2      | science.nasa.gov 3D model (Voyager 1's)                         | NASA VTAD                       | 0.4 MB |
| Pioneer 10, 11 | nasa/NASA-3D-Resources (one model for the twins)                | NASA                            | 0.2 MB |
| Ulysses        | nasa/NASA-3D-Resources, its 72 m wire antenna left out          | NASA                            | 0.2 MB |
| MESSENGER      | nasa/NASA-3D-Resources                                          | NASA                            | 0.3 MB |
| OSIRIS-REx     | science.nasa.gov 3D model (sampling arm out)                    | NASA VTAD                       | 0.5 MB |
| NEAR Shoemaker | nasa/NASA-3D-Resources, cells recoloured                        | NASA                            | 0.1 MB |
| Stardust       | nasa/NASA-3D-Resources, cells recoloured                        | NASA                            | 0.5 MB |
| Mars Express   | ESA SPICE kernels (DSK), our materials; MARSIS booms left out   | ESA SPICE Service, MEX team     | 0.2 MB |
| ExoMars TGO    | ESA SPICE kernels (DSK), our materials (antenna's pose stowed)  | ESA SPICE Service, TGO team     | 0.3 MB |
| JUICE          | ESA SPICE kernels (DSK), our materials (medium-gain stowed)     | ESA SPICE Service, JUICE team   | 0.6 MB |
| Hope           | ours, in Blender                                                | Apsis                           | 0.3 MB |
| Tiangong       | ours, in Blender                                                | Apsis                           | 1.5 MB |
| Hayabusa2      | ours, in Blender                                                | Apsis                           | 0.4 MB |
| Akatsuki       | ours, in Blender                                                | Apsis                           | 0.2 MB |
| Solar Orbiter  | ours, in Blender                                                | Apsis                           | 0.3 MB |
| Lucy           | ours, in Blender                                                | Apsis                           | 0.2 MB |
| DART           | ours, in Blender                                                | Apsis                           | 0.2 MB |
| Hera           | ours, in Blender                                                | Apsis                           | 0.3 MB |

BepiColombo stays ours: its SPICE kernels are binary (DSK), not OBJ.

The ISS is over the 5 MB budget, knowingly: 195,000 triangles of real detail across 343
parts, after the simplifier took what it could without blurring the trusses; it loads
only for its close-up. It and Hubble fly with +Z toward Earth (`pointing` stays Earth): the
station's modules on the nadir side, as it really flies, and Hubble's aft end, its
aperture to the sky.

## Our own

Where nothing free exists, we build the spacecraft ourselves, simplified, and the card
says so ("Modelo 3D simplificado, hecho para Apsis").

### In Blender

New models are built in [Blender](https://www.blender.org/) (5.3, a developer tool like
uv, not an npm dependency): `npm run models -- --id hope` runs
`blender -b --factory-startup -P scripts/models/blender/hope.py -- <out.glb>`, and the
GLB it writes goes through the same pipeline as a download. The script is the model's
source, committed; its header names the references its shapes and sizes come from
(official photos, diagrams, published dimensions). Blender places everything in its own
axes, which the export keeps (no Y-up turn), so a part at Blender's (x, y, z) is at the
body frame's: +Z the antenna, +Y the arrays, metres.

`blender/parts.py` has the pieces, tuned for one hard light, the Sun:

- **Insulation blanket** (`blanket`): any convex shape (`box_shape`,
  `chamfered_box_shape`, `prism_shape`) wrapped in pieces of uneven size, each puffed a
  little and softly wrinkled, with dark seams where the core shows. Its materials (gold,
  pale gold, silver, black, white ceramic) carry a normal map of **crumpled foil**, made
  by the script itself: the texture is cut into Voronoi cells, each a flat facet tilted at
  random, large ones and small ones, over a gentle undulation. Under the Sun the facets
  catch the light one by one, which is what makes blanket read as blanket.
- **Solar arrays:** rigid panels (`solar_panel`, `wing`) and flexible blankets on a mast
  (`flexible_wing`), their cells a colour map of real cells (`cells_material`: each cell
  a slightly different shade, fine silver fingers, the substrate in the gaps), tiled at
  the cells' real size. Strips of mirrors (`mirror_columns`) for arrays that fly near the
  Sun.
- **The rest:** parabolic dishes with a rolled rim (`dish`), engine bells (`nozzle`),
  star trackers' and cameras' baffles (`baffle`), struts, boxes with rounded edges that
  catch a highlight, cylinders and spheres.

Textures are made with numpy when the script runs (nothing to download), and every
random choice is seeded, so a model builds the same every time.

To check one by eye: `scripts/models/blender/render.py` renders it (Cycles) from
three-quarters, from +X, +Y and +Z under a single sun, the AR copy as a standing person
sees it at 1 m, and puts reference photos beside them in one contact sheet:

```sh
blender -b --factory-startup -P scripts/models/blender/render.py -- \
  .cache/models/hope-blender.glb /tmp/hope.png .cache/references/hope/*.jpg \
  --ar public/models/ar/hope-1m.glb
```

Reference photos go in `.cache/references/<id>/`, never committed (they aren't ours).

- **Hope** is a cuboid bus with chamfered edges in gold blanket, its black 1.85 m dish
  on top, two fixed wings of two panels at its top edges, the cells facing the dish's way
  (near Mars, Earth and the Sun stand close in the sky). The instrument deck is on +X,
  the side the app lights.
- **Tiangong** is Tianhe with Wentian and Mengtian on its node's side ports, in a T, and
  flies as the ISS's model does: +Z to nadir, +Y along the labs, Tianhe aft along −X;
  in AR it stands zenith up (`arUp: -z`). The labs' wings run out from their far ends on
  masts, two orange-edged blankets a wing; Tianhe's smaller ones along the labs' axis.
  Visiting craft are left out.
- **Hayabusa2** is a box in pale gold blanket with its two flat high-gain antennas on
  top, two wings of three panels on long yokes, the sampler horn below, the re-entry
  capsule on +X and the ion engines on −X.
- **Akatsuki** is a box in pale gold blanket with its flat round high-gain antenna on
  top, its cameras on +X and two wings of two panels on long booms; the arrays' span
  isn't published, so it's read off JAXA's CG (about 5.2 m).
- **Solar Orbiter** flies, as Parker does, with its heat shield on +Z to the Sun
  (`pointing: sun`): dark Solar Black with silver tape and the instruments' doors, over
  a bus in black blanket; the arrays along ±Y, tilted alike, part mirrors; the dish on
  +X, the instrument boom out of the back and the three radio antennas.
- **Lucy** is a small bus in silver blanket between two round fold-out arrays (UltraFlex,
  7.3 m across: ten gores of dark cells on gold substrate between ribs), facing the
  dish's way; its 2 m dish under a silver cover on +Z, the instrument platform on its
  arm on +X. The wings are drawn fully open; one latched at about 347° in flight.
- **DART** is a box in gold blanket between two roll-out arrays (ROSA, 8.6 by 2.4 m:
  a blanket of cells between two booms, the roller at the tip), its flat radial-slot
  antenna on +Z, DRACO on +X (the way it flew into Dimorphos) and the ion engine on −X.
- **Hera** is a box in gold blanket with its 1.13 m dish on +Z, the instruments on +X,
  and two wings of three panels on V yokes.
- **Psyche** stands upright along X (instrument deck at +X, the Hall thrusters at −X) in
  silver blanket, its 2 m dish under a silver cover on +Z, its two cross-shaped wings of
  five violet panels on long V yokes along ±Y.
- **BepiColombo** is the Mercury Planetary Orbiter with Mio in its sunshield (MOSIF), as
  it flies between orbit insertion and the orbiters' separation, in white high-temperature
  blanket. Its radiator, behind its slanted slats, faces −X: the default pose keeps the
  Sun on the +X side, so the radiator stays in shade, as the real one must. Its wing is
  part mirrors, turned obliquely to the Sun.

(BepiColombo and Psyche were first built in code, with three.js; Blender replaced that.)

## In the 3D view

- **Loading:** `CraftModels` loads a model the first time it's about a pixel across, or
  when its spacecraft is the focus, and gives every material the studio surround (see
  "Light" in ADR 0013). The surround is prefiltered when the first model arrives, not at
  start-up: most visits never come that close, and on WebGPU, prefiltering while the
  scene was still starting froze its frames now and then.
- **Marker to model:** each frame, `modelShows` compares the model's size on screen with
  the marker's (6 px); the larger one is drawn. The near plane follows the camera
  (`nearPlaneKm`: a thousandth of its distance, from 1 mm to 1 km), and the closest the
  camera may come is 0.8 model-lengths.
- **Pose:** `defaultAttitude` points +Z at Earth and rolls the model so the Sun lies in
  its x–z plane (or, with `pointing: sun`, +Z at the Sun with Earth across); the scene
  turns that into a rotation (ecliptic to scene axes).
- **Close-up:** selecting a spacecraft with a model flies straight to it (step 9.4; until
  then a separate button on the card): 2.2 model-lengths away, on the sunlit side. While a model fills the view the
  canvas carries `data-model="<id>"`, and the spacecraft's label steps aside, as do
  orbit lines and trails: from 50 m away they would cross the sky as stray lines.

## Part labels

In a close-up, the model names its main parts (step 11.2), as model-viewer's hotspots do:
a dot on the part and, beside it, a button with its name ("Antena de alta ganancia"); a
tap opens a short note on what that part does on that mission, and Escape or a tap
elsewhere closes it. Juno, Cassini, both Voyagers, James Webb and the ISS have them so
far; `npm run coverage` lists the rest as missing "part labels".

![Juno's parts on a phone, the antenna's note open](part-labels-phone.png)

**Where they're pinned.** Each model's `labels` in `data/models.yaml` (twins share theirs
with a YAML alias, `&voyager` and `*voyager`): a part from the shared list and a point in
the built model's body frame, metres from its centre. The pipeline copies them into
`index.json`, where `parseModelIndex` checks each part is named once and each point lies
within the model. To find a point, open the preview: it draws the labels as white dots,
named, and `&from=0,0,-1;1,1,1` adds the sides you ask for. Pin a thin part (a wing, a
boom's tip) in its middle and a bulky one on its outer side, or at its centre if it's
thinner than the hiding margin below (the ISS's modules). Then try it in the app, from a
few sides.

For our Blender models the plan is for each script to mark the points as it builds the
parts (empties named `label:<part>`, read by the pipeline); none has labels yet, so that
reading isn't written.

**What they say.** `src/ui/parts.ts`: each part's name, shared (`part-<part>` in
`en.ts`), and a note per spacecraft and part (`part-note-<id>-<part>`; the Voyagers share
theirs). `tests/parts.test.ts` checks every labelled part has both; a part without them
isn't shown. `main.ts` hands them to the scene (`setPartTexts`), again after a language
change.

**In the scene** (`#partsOnScreen` in `solar-scene.ts`, `LabelLayer`):

- **When:** while the selected spacecraft's model is drawn, spans at least a quarter of
  the view's narrow side (`PARTS_MIN_SHARE`) and the camera isn't flying in.
- **Turning with the model:** each pin is carried through the model's pose and the
  world's turn, then projected to the screen like any body.
- **Hidden behind the model:** a ray (three's `Raycaster`) from the camera to the pin; if
  it meets the model more than 4% of its length before the pin (`PART_HIDDEN_MARGIN`),
  something stands in front and the label hides. The margin lets a pin sit inside its own
  part: the ray meets the part's skin just before the pin. Rays against a mesh test its
  triangles one by one, and the ISS has 195,000: a ray per part per frame took 7 ms, so
  the scene casts at most one a frame, for each part in turn, and none while the camera
  stays put relative to the model. A label may lag a few frames behind a turn.
- **Placed:** the part labels go first, through the same `placeLabels` as the names, inside
  the room the floating controls leave and off the tool column; the bodies' names then
  keep off them. A part whose label finds no room hides with its dot.
- **Accessible:** the names' layer is `aria-hidden` (the canvas describes the view); the
  parts are in a layer of their own, real buttons a keyboard and a screen reader reach,
  each opening its note as a native popover (`popovertarget`), which brings Escape and the
  tap elsewhere for free. Styles in `styles.css`, from the tokens.
