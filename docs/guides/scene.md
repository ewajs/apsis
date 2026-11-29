# The 3D view

The Sun, the planets and their orbits, and the spacecraft with their trails, in three
dimensions, at true scale with a minimum size on screen, every body named. Code: `src/scene/` (`solar-scene.ts`, `apparent-size.ts`, `label-layer.ts`),
`src/core/frames.ts` (axes, the pair's frame), `src/core/math.ts` (vectors),
`orbitPathThrough` in `src/core/orbits.ts`, and the wiring in
`src/main.ts`. Decisions: ADR 0001 (renderer), 0004 (frames, floating origin), 0005
(scale), 0019 (the camera's frame).

| The inner solar system                         | Earth up close                           | On a phone                        |
| ---------------------------------------------- | ---------------------------------------- | --------------------------------- |
| ![Inner planets and orbits](scene-desktop.png) | ![Earth with its orbit](scene-earth.png) | ![3D on a phone](scene-phone.png) |

## Getting there

The page opens in 3D (ADR 0021; until v0.9 it opened on the 2D map, with a switch).
`main.ts` imports `scene/solar-scene.ts` right after the page, as its own chunk, so the
shell shows at once (13 KB gzipped) with "Preparando la vista 3D…" while three.js (about
230 KB gzipped) arrives. If it can't start (an old device, a failed download), the 2D
map takes its place and a short notice says why. `?view=2d` shows the map on purpose.

`SolarScene.create` makes a three.js `WebGPURenderer`, which uses WebGPU where the
browser has it and falls back to WebGL 2 by itself. The canvas says which in
`data-backend`. `?backend=webgl2` forces the fallback.

## Units and axes

Everything is in **kilometres**, from the data to the scene: no conversion to get
wrong (ADR 0004). The ecliptic frame has z towards ecliptic north; three.js has y up.
`toScene` maps `(x, y, z)` to `(x, z, −y)`, a rotation, so orbits keep turning the
same way; nothing else knows about the difference.

## The floating origin

The GPU stores positions as 32-bit floats: about 7 significant digits. Neptune is 4.5
billion km from the Sun, so a 32-bit position near it can only step by hundreds of km,
and anything near Neptune would jitter between those steps.

So the camera never looks at "the solar system": it looks at a **focus** (the Sun by
default; whatever is selected, see [selection.md](selection.md)). Every frame, `#frame()` works out
each body's position in 64-bit JavaScript numbers, subtracts the focus's position
(`subtract` from `core/math.ts`), and only then hands the result to three.js. Near the focus the numbers
are small and precise; far away they're large and imprecise, but far away is also tiny
on screen. `frames.test.ts` shows the difference: over a km lost near Neptune with
absolute positions, under a centimetre with relative ones. The camera orbits the focus
at the origin, which is why panning is off (and the origin is drawn in the middle of the
room the floating controls leave, `--hud-top` to `--hud-bottom`, through the camera's
`setViewOffset`: on a phone the time dock is taller than the header): a drag turns, the wheel or a pinch zooms
(three.js's `OrbitControls`), and the tool column's + and − (with a mouse; a phone
pinches) call `zoomBy`, which moves the camera within the same limits. Its home button calls `home`: a flight back to the
Sun, to where the camera started.

## From above

The tool column's top-view button (step 10.1) calls `lookFromAbove(true)`: a flight that
keeps the focus and the distance and only changes the angle, to straight above it (half a
degree off, so the view keeps its bearing: what was at the top of the screen stays
there). "Above" is the world's up, which is the pair's orbit normal (see below): ecliptic
north for the Sun, a planet's orbit's north for a planet. Above the Sun the camera also
rises until Mars's orbit fits the screen's narrow side, so the inner planets lie there
like on a map. `lookFromAbove(false)` comes back down to the three-quarter view's 32°.

Every frame the scene checks whether the camera is within 3° of overhead and tells
`main.ts` when that changes (`onAbove`), so the button is pressed while the view is from
above, however it got there, and a drag that tilts it away releases it.

## When the focus has no position

Not every body has a position at every instant: a satellite only within a few days of
its CelesTrak data (`SATELLITE_DAYS`, ADR 0016), a spacecraft only within its coverage,
and anything only once its year has loaded. Time can leave that window at any moment:
playing at a day per second takes the ISS out of it in three seconds, and so does
dragging the slider.

The view then **holds**: `#focusAt` keeps looking where the focus was last seen, carried
along with its parent since (`heldFocus`, `scene/held-focus.ts`), so the ISS ten days
past its data leaves the view beside Earth, as it was, and the card says there's no
position for that date. When time comes back to the data, the view follows the focus
again. A body without a position isn't drawn at all: its marker, its orbit or trail and
its model all hide, so nothing stays where it was last drawn. The canvas says
`data-held="iss"` while it holds, for tests.

A flight to a focus not seen yet (picked at an instant whose year is still loading)
waits where it is until the position arrives, then flies.

Until v0.7.5 a focus without a position sent the origin to the Sun, with the camera a
few thousand km from its centre (inside it), and nothing to see; a model left behind
showed up beside the next focus.

## The camera turns with what it follows

Moving with the focus isn't enough: if the camera's axes stayed fixed to the stars,
whatever the focus circles would swing round the view (Jupiter round Io every 42 hours,
Earth round the ISS fifteen times a second at a day a second). So the camera goes round
with the focus and its **parent** (ADR 0019): a moon's planet, a satellite's Earth, an
orbiter's planet while its track covers the instant, the Sun for planets, small bodies
and spacecraft in cruise. The Sun itself turns with the stars.

`pairFrame` (`core/frames.ts`, pure) gives the pair's axes from their relative position
`r` and motion `v` (two positions a minute apart):

```text
x = r / |r|                  from the parent to the focus
z = (r × v) / |r × v|        square to the orbit's plane, flipped to the side nearer north
y = z × x                    the way the focus goes
```

In those axes the parent never moves: it's always straight down −x. The scene doesn't
turn the camera into them; it turns the world. Every mesh, line, light and the sky sit
in one `THREE.Group` (`#world`), whose quaternion is set each frame to the turn into the
pair's frame (`turnInto`): x to the right, z up, y into the screen. The camera and
`OrbitControls` live outside the group and never know: a drag still orbits the origin,
on top of the turning. Anything that compares the camera with a body goes through the
turn: `#eye` (the camera in the world's axes, for distances and the sky) and `#project`
(a body's position turned, then projected, for labels, taps and crowded moons).

Two rules keep it calm:

- **The pair in view** (`pairInView`): from more than twenty times a pair's separation
  away (`PAIR_SPAN`), the camera turns with the next pair up instead (Io–Jupiter, then
  Jupiter–Sun), so zooming out from Io doesn't wheel the solar system round.
- **No jumps:** when the pair changes under the camera (a zoom past that distance, an
  orbiter arriving at its planet), the new frame is taken over as the world stands
  (`#standing`). Flights, instead, turn the world to the plain frame of the pair they
  end with, so the view is level when they arrive ([selection.md](selection.md)).

## True scale with a minimum size

Bodies are spheres of their true radius (`size.radiusKm`, [objects.md](objects.md)), scaled up only when that
would make them smaller than 7 px across on screen (12 px for the Sun):

```text
units per pixel at distance d = 2 · d · tan(fov / 2) / viewport height
drawn radius = max(true radius, 3.5 px × units per pixel)
```

`displayRadius` does this per body, per frame, from the camera's distance. From 3 AU
away, on a screen 800 px tall, one pixel spans about 465,000 km, so Earth is drawn
about 250 times its size; up close it's drawn at its true size.
That's the "minimum on-screen size" of ADR 0005; the scale switch (below) turns it off.

## Orbits that pass through their planets

Drawing an orbit as evenly spaced points works from afar but fails up close, for two
reasons:

- **Chords.** 360 points around Neptune's orbit are 78 million km apart; a straight
  segment between two of them strays up to about 170,000 km from the curve, seven
  Neptune radii.
- **Drift.** A planet wanders up to about 0.0004 AU (60,000 km) from one epoch's
  osculating ellipse (ADR 0010).

`orbitPathThrough(elements, count, position)` solves both: it starts and ends the loop
at the planet, packs points densely there (from about 100 km apart at Mars to 2,400 km
at Neptune: well inside the planet either way) and sparsely on the far side, and shifts the whole ellipse by the planet's drift, so it passes exactly
through the planet. The shift is invisible at solar-system scale. The scene recomputes
orbit lines only when the time or the focus changes, never per frame.

## Spacecraft and trails

Spacecraft are a few metres across, so they're always drawn at their minimum: a 6 px
dot in the spacecraft colour (`--color-craft`), unlit. Behind each one, its last 30
days (`trailPoints` in `core/trails.ts`, the same function the 2D map uses), drawn as a
line relative to the focus and recomputed only when the time or the focus changes,
like the orbits.

Past the end of a spacecraft's data, where it coasts on by two-body motion (ADR 0022,
`coastsFrom` on its `SceneBody`), its trail is worked out from its projected positions, a
point a day, and drawn **dashed**; one coasting round a planet shows its last ellipse
instead, dashed too. Dashes are lengths in space, so each frame `#dash` sets them to
`DASH_PX` on screen at the spacecraft's distance (`unitsPerPixel`), and
`computeLineDistances` measures the line whenever it's redrawn. The solid and dashed
materials are kept on the line (`userData`) and swapped as time crosses the end of the
data.

Up close the trails show their limits: with one sample a day, Juno's trail around
Jupiter is a jagged polygon, and Juno itself whips out of a close-up frame. That's the
interpolation finding of step 1.3; the close-ups (M7) fix it with Jupiter-centred orbits
from daily elements.

## Labels

Names are HTML, not drawn into the scene: crisp at any size, in the visitor's
language, and nothing to rebuild when it changes. `LabelLayer` keeps one `<span>` per
body over the canvas. Every frame, `#placeLabels` projects each visible body to the
screen (three.js's `Vector3.project`, which gives -1…1 coordinates, turned into CSS
px), works out its radius in px, and hands the list to `placeLabels` in
`core/labels.ts`: the same algorithm the 2D map uses. In 3D the selection's label is
placed first, then the planets' (the few anchors the eye finds its way by), then the
spacecraft's, then moons and small bodies; with some 30 missions, spacecraft crowd
around Earth and yield there. The 2D map still puts spacecraft before planets. A label
with no free spot hides; a label whose position hasn't changed isn't touched.

Body names come from the objects (shared with the map), mission names from the
catalogue; `main.ts` renames them after a language switch (`setNames`).

In a close-up the same layer names the spacecraft's parts, as buttons that open a note
(step 11.2); they're placed first, and the names keep off them. See "Part labels" in
[models.md](models.md).

## Tilt, spin and rings

Each planet (and the Sun) is tilted and turned to how it stands at the shown instant,
from the IAU rotation models, and Saturn's rings lie in its equatorial plane. See
[rotation.md](rotation.md).

## The sky

Behind everything, Solar System Scope's Milky Way texture on a sphere seen from inside
(`#skyFor`). It follows the camera, so it always looks infinitely far away, is drawn
first without touching the depth buffer, and is dimmed (`SKY_BRIGHTNESS`) so names and
orbits stay readable.

The texture is in galactic coordinates: the Milky Way runs along its middle row and the
galactic centre is its brightest spot, at its centre. `galacticAxes` (in
`core/frames.ts`) gives the real directions of the galactic centre (in Sagittarius,
5.6° south of the ecliptic) and of the galactic pole (the plane is tilted 60° to the
ecliptic), and the sky sphere is turned to match. That's as far as it goes: no known
bright star (Sirius, Canopus, Vega…) shows up where it should in either orientation of
the image, so it's artwork, not a star catalogue, and the guide says so.

## Scale

"Tamaños reales", in the tool column's menu (`ui/view-tools.ts`, shared with the map,
where it's "Distancias reales"), switches the 3D view between planets enlarged to their
minimum on-screen size and true sizes,
where they shrink below a pixel and only their names show where they are. Spacecraft
keep their markers either way. Each view remembers its own setting.

## Light and depth

A point light at the Sun lights the planets (no fall-off with distance: at these
scales physical fall-off would leave Neptune black), with a faint ambient light so
night sides don't vanish. The Sun itself is unlit (it _is_ the light). The renderer uses
a **logarithmic depth buffer**, which keeps depth precise from a kilometre to a
thousand AU on both backends.

## Testing it

`tests/e2e/scene.spec.ts` runs on four Playwright projects:

| Project   | Browser                                | Backend it must get             |
| --------- | -------------------------------------- | ------------------------------- |
| `phone`   | Chromium, Pixel 7                      | WebGL 2 (forced)                |
| `desktop` | Chromium                               | WebGL 2 (forced)                |
| `iphone`  | WebKit, iPhone 13                      | WebGL 2 (WebKit's own fallback) |
| `webgpu`  | Chromium's newer headless, SwiftShader | WebGPU                          |

The default headless Chromium offers WebGPU but can't show its frames, so `phone` and
`desktop` force the fallback, as gravitas does. The `webgpu` project uses the newer
headless Chromium with a software GPU, which can. The tests check the backend, count
Sun-coloured pixels in the middle, find Neptune up close, switch views, and check the
fallback when the 3D code can't load. A software GPU says nothing about speed on a
real phone; that needs a device.
