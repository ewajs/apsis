# Plan

One step is one reviewable PR. `[ ]` planned, `[~]` in progress, `[x]` done. Details
are settled when a step starts. Each milestone ends with a `0.N.0` release.

**From M5 on the work runs unsupervised** (the owner, 2026-11-28): the agent merges its
own PRs once CI is green and the full local browser matrix passes, releases each
milestone (tag, GitHub Release, live check) and posts a summary at each release: what
shipped, the calls it made alone, and what needs a human (a real phone, taste). Open
questions get an ADR marked _Proposed_ with an easily reversed default. Wherever an
orbit is computed rather than taken from a source, or a model is our own, the app says
so.

## M0 — Foundation

- [x] **0.1 Charter and decisions.** README, AGENTS/CLAUDE, CONTRIBUTING,
      ARCHITECTURE, ADRs 0001–0009, this plan. **Verify:** links resolve, docs agree
      with each other, planned behavior labeled as planned.
- [x] **0.2 Scaffold and delivery.** Node 24, Vite, TS strict, ESLint (with folder
      boundaries), Prettier, Vitest, `npm run check`, PR CI, Pages deploy of a
      placeholder page under `/apsis/`. **Verify:** clean install, check and build; a
      deliberately wrong import fails lint; the placeholder is live. Live at https://ewajs.github.io/apsis/ on 2026-11-22; the first deploy
      needed one re-run (the deploy action asked for the artifact before GitHub listed it).
- [x] **0.3 Bilingual shell and PWA.** Lit app shell, design tokens, `@lit/localize`
      with es-AR and English, language switch, manifest, icon, service worker.
      **Verify:** switch without reload; installs and opens offline on a phone. Live
      2026-11-22: shell, manifest, service worker and an offline reload checked in a
      headless phone browser; install on a real phone still to try.

## M1 — Data you can trust (v0.1.0)

- [x] **1.1 Horizons client and parser.** Pure parser in `core` tested against
      recorded responses; `npm run data` fetches the planets and five spacecraft for
      the live window and writes chunks. **Verify:** chunks validate; a Horizons error
      fails the run with a clear message.
- [x] **1.2 Catalogue.** YAML schema and validation, five bilingual entries, and a
      verification table in `docs/guides/data.md` for every candidate below: Horizons
      ID, coverage, status, source. **Verify:** a broken entry fails validation.
- [x] **1.3 Time and interpolation.** UTC → TDB, cubic Hermite, chunk lookup, "no data
      for this date". **Verify:** against Horizons samples between the daily ones,
      within a stated tolerance; a guide explains Hermite with a diagram.
- [x] **1.4 The 2D map.** SVG top-down view of the ecliptic: Sun, planets, spacecraft
      and their trails, at the current instant, with optional log distance. Also brought
      forward from 1.6: the data date in the footer.
      **Verify:** positions match Horizons for a chosen date; readable at 375×667.
- [x] **1.5 Planet orbits.** Osculating elements from Horizons, committed; ellipses
      drawn on the map. **Verify:** each planet's current position sits on its ellipse.
- [x] **1.6 Weekly refresh.** Scheduled build (weekly, not daily, agreed 2026-11-23), and
      the recovery if GitHub's 60-day rule ever switches it off (ADR 0008). **Verify:** a scheduled run deploys
      fresh data.

Spacecraft checked in 1.2 (the first five shipped in M1; the catalogue grows from 4.3 on,
representative kinds of journey first): BepiColombo,
Hera, JUICE, Europa Clipper, Psyche, Juno, Lucy, Parker Solar Probe, Solar Orbiter,
New Horizons, Voyager 1, Voyager 2, MMX, Tianwen-2. Each needs a Horizons ephemeris;
those without one get `horizons: null` (ADR 0009).

## M2 — The 3D scene (v0.2.0)

- [x] **2.1 Scene.** `WebGPURenderer` with WebGL fallback, floating origin, log depth,
      camera controls, Sun and textured planets (true size with minimum on-screen size),
      orbit lines that pass through their planets, 2D/3D switch, the 3D code loaded only
      on demand, WebKit (iPhone) and WebGPU browser tests. **Verify:** no jitter zoomed in
      near Neptune (unit-tested, and Neptune found up close on every backend); runs on a
      mid-range phone: still to try on a real device.
- [x] **2.2 Spacecraft.** Markers, labels with decluttering (HTML, sharing `placeLabels`
      with the map), trails. **Verify:** positions match the 2D map (both use the same
      interpolation and `trailPoints`); labels in both languages, apart, on every backend.
- [x] **2.3a Planets that turn.** Axial tilt and spin from the IAU rotation models, and
      Saturn's rings in its equatorial plane. **Verify:** the Sun overhead near longitude
      180° at Greenwich midnight, at the solstice latitude; textures never mirrored.
- [x] **2.3b The look.** Star and Milky Way background, the true-scale button in 3D.
      **Verify:** the owner reviews the look.

## M3 — Time (v0.3.0)

Goal (agreed 2026-11-23): every mission's whole history, from launch to its end or to
now, without daily updates (ADR 0003).

Shape: ADR 0011 (accepted 2026-11-23).

- [x] **3.1 The time controller.** One owner of the displayed instant and its rate in
      `main.ts`; `?t=` follows it. No UI yet beyond the address bar.
- [x] **3.2 The slider.** Play, pause, speed (real time, 1 day, 1 week, 1 month per
      second), direction, "now"; along the bottom, on phone and desktop. Within the live
      window only.
- [x] **3.3 The archive.** `npm run data:archive`, `data/archive/` committed, the live
      window from 1 January, `data/archive/` and `data/live/` paths, loading years on
      demand, cache-first for the archive. 2025 archived for every body to prove it; the
      full history from launch is 3.5.
- [x] **3.4 Encounters.** `encounter: true` milestones get hourly samples ±3 days.
- [x] **3.5 Cassini and the full history.** Cassini (1997–2017) and every catalogue
      mission archived from launch; planets from 1977.

## M4 — Pick one (v0.4.0)

The interface first (ADR 0012, direction A chosen 2026-11-23), then picking a mission.

- [x] **4.0a The new frame.** Typefaces, glass panels and their solid fallback, icons, the
      view under floating controls, the info panel instead of the footer, the tool column.
- [x] **4.0b The time dock.** Compact, one row on phones, a fixed-width date.
- [x] **4.0c Moving around the 2D map.** Zoom (wheel, pinch, buttons), pan, recentre.

- [x] **4.1 Picker and selection.** List, search, selection, camera flies to it.
- [x] **4.2 Mission card.** Distance from Earth, light-time, speed, next milestone,
      blurb, links.
- [x] **4.3 More kinds of journey.** JWST (parked at L2, Earth's neighbourhood),
      BepiColombo (Mercury), New Horizons (the Kuiper belt). The catalogue then grows one
      entry at a time, by PR: representative first, everything eventually.
- [x] **4.4 More ended missions.** Rosetta (a comet), Galileo, Dawn (moved from M3's 3.6
      at the v0.3.0 release; the archive they need is in place).

## M5 — Spacecraft models (v0.5.0)

The owner's priority: models and AR first, and they should look stunning (up to about
5 MB each; data is where we save, not models).

- [x] **5.1 Model survey.** For each mission: the best free model, its exact licence and
      credit (NASA 3D Resources are mostly public domain; ESA's terms vary), or "build
      our own" with reference dimensions. Recorded in ADR 0013 and the models guide.
- [x] **5.2 The model pipeline.** `npm run models`: fetch each source, convert to GLB,
      scale to metres, orient to a common frame, compress; committed outputs with a
      credits file. ADR 0013.
- [x] **5.3 Models in 3D.** Focus a spacecraft and zoom in: the marker hands over to the
      model once it's big enough on screen; lit by the Sun, its shadow side dark.
- [x] **5.4 Attitude.** A sensible default pose per spacecraft (Horizons has none):
      the high-gain antenna to Earth, or the arrays to the Sun, as each one flies.
- [x] **5.5 Our own models.** Where nothing free exists: a simplified model built in
      code (bus, arrays, dish, booms), labelled as ours on the card.
- [x] **5.6 Credits and caching.** Model credits in the info panel and the card;
      models load on demand and stay cached for offline once seen.

## M6 — AR (v0.6.0)

- [x] **6.1 A spacecraft in your room.** Hand the model to the phone's AR viewer at real
      size: Scene Viewer on Android (GLB), Quick Look on iPhone (USDZ, made with
      three.js's exporter).
- [x] **6.2 A tabletop solar system.** The scene at the shown instant as a snapshot,
      sizes enlarged and the scale stated, handed off the same way.
- [x] **6.3 Live AR,** only if the snapshot falls short (WebXR on Android).

## M7 — Close-ups (v0.7.0)

- [x] **7.0 Positions from daily elements.** `core/elements.ts`: Kepler propagation and
      blending between samples, tested against Horizons (ADR 0015).

- [x] **7.1 Target-centred views.** A view centred on a planet or small body, with a
      smooth hand-over from the solar system.
- [x] **7.2 Moons.** The Moon, Io, Europa, Ganymede, Callisto, Titan, Enceladus.
- [x] **7.3 Small bodies.** Pluto, Ceres, Vesta, 67P, Arrokoth, Psyche, Didymos; real
      shapes where a free shape model exists. Done as spheres; real shapes for Phobos,
      Vesta, 67P and Arrokoth since v0.7.4, Deimos since v0.7.5 and Didymos since v0.8.0
      (published models); Psyche an approximate shape of ours since v0.8.0.
- [x] **7.4 Orbiters from daily elements.** Osculating elements once a day from
      Horizons, propagated in between (tiny data; disclosed as computed): Juno's
      perijoves, Cassini's Grand Finale, BepiColombo at Mercury, Dawn, Rosetta at 67P.
      Dawn (Vesta, Ceres) and Rosetta (67P) deferred: Horizons gives no elements around
      small bodies ("required masses not defined"); they need elements from positions
      and a body's mass, and Dawn two centres.

- [x] **7.5 Mars orbiters** (time-boxed): MRO, MAVEN, Mars Express, TGO, Odyssey, and
      others Horizons has.
- [x] **7.6 Earth orbit** (time-boxed): the ISS, Hubble and Tiangong, from CelesTrak
      orbital data fetched by CI (free, no key, once a day), propagated in `core` with an
      ellipse plus Earth's-bulge drift: approximate, and labelled so. The data run goes
      daily.

## M8 — Everyone (v0.8.0)

- [x] **8.1 The catalogue to about 30 missions,** each fact-checked with sources:
      Voyager 2, Pioneer 10 and 11, Ulysses, MESSENGER, JUICE, Lucy, Hera, Solar Orbiter,
      Hayabusa2, OSIRIS-REx/APEX and more. Parallel research, one PR per few entries.
      Done: 15 missions (36 in all), Bennu, Ryugu and Apophis, 16 more moons, and the
      archive back to 1972 for the Pioneers. Giotto, Mariner 10, Magellan and Viking 1
      have no trajectory in Horizons.
- [x] **8.1b Mission pictures.** Three or four per mission (the spacecraft, its clean
      room, its launch, its most famous picture), with credit, licence and a caption,
      in the card's story and a full-screen viewer (ADR 0017). The 21 missions first
      (all but Tiangong and Hope, which have no freely licensed pictures); 8.1's new
      missions as they land (OSIRIS-REx, DART, Voyager 2, the Pioneers, Ulysses, MESSENGER, JUICE, Lucy, Solar Orbiter, NEAR Shoemaker and Stardust; not Hayabusa2, Akatsuki or Hera).
- [x] **8.3 The January archive, automatic.** A scheduled job opens the archive PR.
- [x] **8.4 Updates while open.** A new version waits for a safe moment, then the page
      reloads where it was and says so; a missing lazy file reloads once (ADR 0018).
- [x] **8.5 The camera and navigation** (ADR 0019): the 3D camera turns with the focus
      and its parent, so the parent stays put; closing the card keeps the view, and
      going back is explicit (home, a parent on the card); a tap on empty space does
      nothing.

## M9 — Objects (v0.9.0)

Contract first, on the Sun and planets; then moons, small bodies and spacecraft.

- [x] **9.1 One data model for everything Apsis shows.** TypeScript interfaces with a
      hierarchy: `SpaceObjectBase<R>` → `NaturalBody<R>` → `Star`, `Planet`, `Moon`,
      `SmallBody`, and `Spacecraft<R>`. `R` is how an object refers to another: an
      `ObjectId` in YAML, the object itself in memory. A linked catalogue built once at
      load, so `io.around` is Jupiter and `jupiter.satellites` its moons; the generated
      look, shapes, models and gallery joined by id. `npm run coverage` lists what's
      missing. The Sun and planets first.
- [x] **9.2 One card for every object:** facts, photos, links (Wikipedia in Spanish and
      English among them), up and down the hierarchy.
- [x] **9.3 AR for every object at 1 m:** planets as globes with their maps, irregular
      bodies with their shapes; real size only for spacecraft up to 35 m.
- [x] **9.4 A spacecraft, straight to it:** selecting one goes to the spacecraft itself,
      with no separate close-up step.
- [x] **9.5 Moons, small bodies and spacecraft** move onto the model, in that order.

## M10 — World and time (v0.10.0)

- [x] **10.1 3D is the only view.** A top-down (zenithal) camera preset replaces the
      2D/3D toggle; the 2D map stays, code kept, only as a fallback where 3D can't start.
- [x] **10.2 A slimmer tool column** on the right; zoom by gestures on phones.
- [x] **10.3 Speed as a logarithmic slider** with detents: pause in the middle, reverse
      to the left; real time, 1 min/s, 1 h/s, 1 day/s, 1 week/s, 1 month/s, 1 year/s.
      Play starts at a rate suited to the focus.
- [ ] **10.4 The date by events** rather than a slider: what's coming up ("Próximamente":
      flybys, arrivals across missions) and milestones. To design with the owner.
- [x] **10.5 The future.** Each mission's planned trajectory from Horizons as far as it
      goes, marked "plan de vuelo, puede cambiar"; then a two-body projection up to 10
      years ahead, dashed, "posición proyectada, sin maniobras". Ended spacecraft that
      still fly (the Pioneers, Ulysses, Dawn at Ceres) projected; destroyed or landed
      ones gone (`afterData: 'coasts' | 'gone'`).

## M11 — Polish (v0.11.0)

- [ ] **11.1 Look and feel:** subtler animated transitions and expansions, better use of
      the screen, the card and the gallery viewer.
- [x] **11.2 Part labels on spacecraft models** in close-up: HTML labels anchored to
      points per model. Juno, Cassini, the Voyagers, James Webb and the ISS first; the
      rest as `npm run coverage` lists them.
- [ ] **11.3 The 2D map's label order.**
- [ ] **11.4 A user guide** in VitePress (or similar), educational: how Apsis works and
      how it was made (data sources, methods, models, AR).

## M12 — Hardening (v0.12.0)

- [ ] **12.1 Budgets in CI.** Bundle size; a frame-rate floor in software rendering.
- [ ] **12.2 Accessibility audit** in the browser tests (axe).
- [ ] **12.3 Link previews** per mission, generated at build.
- [ ] **12.4 Offline and failure states,** made solid.
- [ ] **12.5 About the data:** Horizons, computed orbits, model credits, in the app.
- [ ] **12.6 Moons only near their planet:** 27 moons add about 430 KB gzipped per
      year shown on a first visit.

## M13 — Stories (v1.0.0)

- [ ] **13.1 Guided tours as data:** time, camera and captions, shareable links.
- [ ] **13.2 The first tours:** Voyager's Grand Tour, Cassini's 13 years, Rosetta's
      chase, New Horizons at Pluto.
- [ ] **13.3 1.0.**

## Later, not planned

SPICE for missions Horizons lacks; a link to fly a trajectory in gravitas.

Low priority:

- A third fixed AR size, "on the table" (30–40 cm).
- Android WebXR AR for spacecraft, with live scale and labels.
- The remaining irregular-moon shapes: Amalthea, Proteus, Nix and Hydra (scripts ready
  on the local branch `wip/moon-shapes-rest`).

## Releases

### v0.9.0 — Objetos / Objects (2026-11-29)

One card for everything Apsis shows.

- One card for every object: the Sun, the planets, 27 moons, 10 small bodies and 36
  spacecraft, with facts, pictures (about 108 new), links to Wikipedia and the agencies,
  and the way up and down the hierarchy (a moon to its planet, a planet to its moons).
- AR at 1 m for every natural body: planets as globes with their maps, Saturn with its
  rings, irregular bodies in their shapes. "Tamaño real" only for spacecraft up to 35 m.
- Selecting a spacecraft goes straight to its model, the card folded out of its way.
- Underneath, one data model for every object, and `npm run coverage` listing what each
  still lacks.

### v0.8.0 — Todos / Everyone (2026-11-29)

36 missions, 27 moons, real shapes and pictures for each mission.

- 15 more missions, 36 in all: Voyager 2, Pioneer 10 and 11, Ulysses, MESSENGER,
  OSIRIS-REx/APEX, Hayabusa2, DART, Hera, JUICE, Lucy, Solar Orbiter, Akatsuki, NEAR
  Shoemaker and Stardust, each fact-checked; the archive back to 1972.
- 16 more moons (Saturn's other seven, Amalthea, Uranus's five, Proteus, Nix, Hydra), and
  Bennu, Ryugu and Apophis.
- Real shapes for Didymos, Bennu (with its map), Ryugu, Apophis, Hyperion and Phoebe;
  an approximate one of ours for Psyche.
- Spacecraft models: NASA's, ESA's from its SPICE service (JUICE among them), and ours in
  Blender (Hope, Tiangong, Hayabusa2, Akatsuki, Solar Orbiter, Lucy, DART, Hera,
  BepiColombo, Psyche).
- A photo gallery for each mission, with credit, licence and caption.
- The 3D camera turns with the focus and its parent; calmer navigation: closing the card
  keeps the view, home flies 3D back to the Sun, the card goes one level up, a pinch
  never selects.
- Apsis updates itself while open, at a safe moment.
- Fixes: no jump to the Sun, no duplicated models, no double-tap page zoom.

### v0.7.5 — ESA's Mars Express and TGO (2026-11-28)

- Mars Express and the ExoMars Trace Gas Orbiter up close and in AR, from the shapes
  ESA's SPICE service publishes (CC BY-NC 3.0 IGO), dressed in Apsis's materials.
- Deimos takes its real shape too.

### v0.7.4 — Real shapes (2026-11-28)

- Phobos, Vesta, comet 67P and Arrokoth take their real shapes up close, from the
  models NASA's Planetary Data System and ESA's Rosetta team published; each card
  credits its own.

### v0.7.3 — A moon in front of its planet (2026-11-28)

- A moon seen with its planet behind it stays in sight, instead of vanishing.

### v0.7.2 — Fixes from a real phone (2026-11-28)

- Each spacecraft's model stays with it: looking at one no longer brings along the
  models of those seen before.
- Flights keep where they go in view all the way, instead of looking at empty space
  and jumping at the end.
- The solar system on your table shows in Quick Look, not a blue ball with a ring.
- James Webb stands mirror-up in AR, its telescope in sight.

### v0.7.1 — AR at two sizes (2026-11-28)

- A spacecraft in AR comes in two sizes: "En tu casa (RA)", 1 m long and resizable,
  and "Tamaño real (RA)", locked at its true size; the card says what to expect under
  each ("1 m · escala 1:109", "109 × 57 m, 67 m de alto").
- On an iPhone it opens at once: Quick Look's files are made ahead, the 1 m one fetched
  as soon as the card shows, and the last few kept for offline.

### v0.7.0 — Close-ups (2026-11-28)

Down to the planets, their moons and what orbits them.

- Orbiters on their real orbits around their planet: Juno's long loops and Galileo's around Jupiter,
  Cassini's around Saturn, BepiColombo at Mercury, and six Mars orbiters (MRO, MAVEN,
  Mars Express, TGO, Odyssey, Hope), from daily orbital elements, and said so.
- Eleven moons, from our Moon to Charon, each on its orbit and with its map; Pluto,
  Ceres, Vesta, Psyche, Didymos, comet 67P and Arrokoth.
- The ISS, Hubble and Tiangong around Earth, from CelesTrak's data of the day: an
  approximate orbit, labelled so, with height, speed and the time a turn takes. NASA's
  ISS and Hubble models up close.
- The card folds into a pill, keeping the selection, so nothing hides the spacecraft;
  it folds by itself on a close-up.

### v0.6.0 — AR (2026-11-28)

Apsis in your room, through the phone's own AR.

- "En tu casa (RA)" on a spacecraft's card: the spacecraft at real size, standing on
  your floor, in Quick Look (iPhone) or Scene Viewer (Android).
- "El sistema solar en tu mesa (RA)" in the tool column: the planets, their orbits and
  every spacecraft as they are at the shown instant, about 1.2 m across, on your table;
  live in the browser on Android.
- Only on phones that can: a desktop shows neither.

### v0.5.0 — Spacecraft models (2026-11-28)

Every spacecraft, up close, as it really looks.

- All twelve spacecraft as 3D models at true size: ten from NASA (Juno, Europa Clipper,
  Parker, Voyager 1, New Horizons, James Webb, Cassini, Galileo, Rosetta, Dawn), and our
  own simplified BepiColombo and Psyche where no free model exists.
- "Ver la nave de cerca" on the card: one continuous dive from wherever you are to the
  spacecraft's sunlit side, across ten orders of magnitude; and back out.
- Each one in the pose it flies in: the antenna to Earth, or a shield to the Sun (Parker,
  James Webb).
- Lit by the Sun, with a soft fill so metal reads as metal; orbit lines step aside up
  close.
- Credits on each card and in the info panel; models kept for offline once seen.

### v0.4.0 — Pick one (2026-11-24)

A new look, a map you can move around, and every mission one tap away.

- The view fills the screen and the controls float over it in glass panels (ADR 0012);
  the info panel holds the credits, the data date and the version.
- A compact time dock: one row on a phone, a date that keeps still, speed and direction
  in one menu.
- The 2D map zooms and pans: wheel, pinch, double tap, drag, the keyboard and the tool
  column's buttons.
- Search for any mission or planet, or tap it on the map or in 3D: the map rings it and
  brings it to the middle, the camera flies to it, and links keep it (`?focus=`). An
  ended mission takes you to when it flew.
- Its card: distance from the Sun and from Earth, how long a signal takes, speed, the
  last and next milestones, what it's for and where to read more.
- Six more missions, each from launch: New Horizons, BepiColombo (in orbit around
  Mercury since 21 November 2026), James Webb, Galileo, Rosetta and Dawn. Twelve in all.

### v0.3.0 — Time (2026-11-23)

Move through every mission's history, forwards and backwards.

- A time bar: play and pause, forwards or backwards, at real time or a day, a week or a
  month per second; "now"; and a slider from 1977 to two months ahead. Links keep the
  moment (`?t=`).
- Every planet since 1977 and every mission since launch, including Cassini
  (1997–2017), loaded a year at a time as you go, and kept offline once seen.
- Close passes (flybys, perihelia, arrivals) sampled hourly: Parker's perihelion now
  drawn within 2 km.

### v0.2.0 — The 3D scene (2026-11-23)

The solar system in three dimensions, one tap from the map.

- The Sun and the planets at true scale, drawn at least a few pixels across so you can
  find them, or at true size on request; textured, tilted and spinning as they really
  stand (IAU rotation models), Saturn with its rings.
- The five spacecraft with their last 30 days, every body named, names kept apart.
- Orbits that pass exactly through their planets, and a floating origin, so close-ups
  (`?focus=neptune`) are steady.
- The Milky Way behind it all, along the real galactic plane.
- WebGPU where the browser has it, WebGL 2 elsewhere; the 3D code loads only when you
  ask for it.

### v0.1.0 — Data you can trust (2026-11-23)

The first release: an installable, bilingual app showing where five deep-space
missions are right now, on a 2D map of the solar system.

- Positions for the planets and Juno, Europa Clipper, Psyche, Parker Solar Probe and
  Voyager 1 from JPL Horizons, refreshed weekly, interpolated to the current instant
  (cubic Hermite, measured against Horizons).
- A map from above the ecliptic, on a log or a true scale, with planet orbits,
  spacecraft trails and labels that avoid each other.
- A hand-written bilingual mission catalogue, validated on every build.
- Spanish (Argentina) and English; installs to the home screen and opens offline.
