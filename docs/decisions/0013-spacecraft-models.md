# 0013. Spacecraft models

- Status: Accepted (taken unsupervised under the owner's mandate of 2026-11-28: models
  should look stunning, up to about 5 MB each; free models respecting their licence, or
  our own, simplified). Implemented from step 5.2.
- Date: 2026-11-28

## Decision

- **Sources, in order:** NASA's own models (science.nasa.gov 3D resources and the
  `nasa/NASA-3D-Resources` repository: "free and without copyright", NASA credited as
  the source); otherwise **our own**, built in Blender from simple parts (at first in
  code) and labelled "simplified, made for Apsis" on the card. Every model's credit and licence travel with
  it (`public/models/index.json`) and show on the card.
- **ESA's SPICE kernels, used** (amended 2026-11-28, v0.7.5, the owner's call): their
  shapes are CC BY-NC 3.0 IGO, which a free, non-commercial app meets with credit. The
  code stays MIT; each asset keeps its own licence, stated beside it and on the card (as
  the textures' CC BY), so a commercial fork would have to replace those files. Only
  files under a mission's `kernels/` folder, which the licence names. Mars Express, TGO
  and JUICE so far.
- **Not used:** ESA's Scifleet models (their terms forbid redistribution and derivative
  works without written permission), NASA's Eyes assets (no licence stated), and
  Sketchfab uploads of unclear provenance. BepiColombo and Psyche are therefore ours.
- **Ours in Blender** (amended 2026-11-28, v0.8.0, under the owner's mandate that the
  models look stunning, up to about 12 MB): a Python script per model in
  `scripts/models/blender/`, run headless by the pipeline, the shared parts in
  `parts.py`. Blender gives what three.js geometry built in Node could not easily:
  textures made in the script (crumpled foil as a normal map, real solar cells),
  bevelled edges, and renders to compare against photos. Blender is a developer tool,
  like uv; the built files are committed, so neither the app nor CI needs it.
- **One pipeline,** `npm run models` (`data/models.yaml` → `public/models/`): fetch (cached
  in `.cache/`), bring into **one body frame** (metres, centred, +Z along the high-gain
  antenna, +Y along the solar arrays), scale to the real size, merge and prune, quantise
  and **Meshopt**-compress. The outputs are committed, like the data archive: a build
  never depends on a third party being up. Up to about 5 MB a model.
- **In the scene,** a model loads the first time it could matter (about a pixel across, or
  when its spacecraft is the focus) and replaces the marker once it's bigger on screen
  than the marker (ADR 0005 amended). The near plane follows the camera down to
  millimetres; the camera may come within 0.8 model-lengths.
- **Attitude:** Horizons has none, so each model takes the pose most fly in: antenna to
  Earth, rolled so the Sun lies across the arrays' axis (`core/attitude.ts`). Those that
  fly with a shield to the Sun (Parker's heat shield, Webb's sunshield) say
  `pointing: sun` and turn it there, Earth across.
- **Light:** the Sun is the key light. Models alone also reflect a soft studio surround
  (three's `RoomEnvironment`, prefiltered, at 0.45): in space there's nothing else to
  reflect and metal goes black, and every spacecraft render cheats the same way.
  Planets don't get it; their night sides stay dark.
- **Close-up:** selecting the spacecraft (since step 9.4, amended 2026-11-29; until then
  the card's "Ver la nave de cerca") flies from wherever the camera is to
  2.2 model-lengths from the spacecraft, on its sunlit side (55° round from the Sun, 18°
  up), the distance shrinking by equal factors; a flight's length grows with the orders
  of magnitude it crosses (0.9 to 3.2 s), none with reduced motion.

## Reasons and alternatives

- **Meshopt over Draco:** three ships its decoder as a small module (no WebAssembly file
  to host), and it compresses animation-free meshes about as well. Several NASA files
  arrive Draco-compressed; the pipeline decodes them.
- **Committed outputs over building in CI:** models change rarely, the sources are big
  (up to 45 MB), and a vanished source would break deploys.
- **Our own models over NC assets:** a little less detail, in exchange for every file in
  the repository being reusable on the same terms.
