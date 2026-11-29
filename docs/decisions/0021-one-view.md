# 0021. 3D is the view; the 2D map only stands in

- Status: Accepted (agreed with the owner, built unsupervised, 2026-11-29). Amends ADR
  0001 (the map as a view of its own) and 0012 (the view switch in the header).
- Date: 2026-11-29

## Context

Since M1 Apsis opened on a 2D map, with a **2D / 3D** switch in the header. By v0.9.0 the
3D view does everything the map does and much more (close-ups, moons, models, the camera
that turns with what it follows), and the owner: "2D at this point is crap compared to 3D,
and the toggle isn't intuitive. 2D has to go fully into the background… a top-down view of
the 3D, a bit less illustrative, but it doesn't take you out of the world."

## Decision

- **The page opens in 3D.** The switch is gone; three.js loads right after the page
  (still its own chunk, so the shell shows at once and says "Preparando la vista 3D…").
- **The top view** replaces what the map was for: a button in the tool column flies the
  camera to straight above the focus (`lookFromAbove` in the scene), looking down on its
  orbit's plane (ecliptic north for the Sun), and back down to the three-quarter view.
  It keeps the focus, the distance and the bearing; above the Sun it rises at least far
  enough to show Mars's orbit across the screen's narrow side, the inner planets laid out
  like a map. The button is pressed while the camera is within 3° of overhead, however it
  got there (a drag counts), and stops being pressed when a drag takes it away.
- **The map stays, as a fallback:** where 3D can't start (no WebGL 2, the code can't
  load), the map shows with a notice, as before. `?view=2d` asks for it on purpose, and
  stays in the address; the browser tests about the card, the picker and the time bar
  use it (fast, and the same in every browser). Its code is unchanged, and it isn't
  redrawn while hidden.
- **Old links** with `view=3d` open as any other: the parameter is ignored and dropped.

## Consequences

- Every visit loads three.js (about 230 KB gzipped) right after the page, not only those
  that asked for 3D. It was already precached by the service worker.
- What only the map said is gone from the default view: the list of bodies with "no data
  for this date" (the card still says it for the selection).
- The map's own label order (step 11.3) and anything else only the map has now matter only
  for the fallback.

## Alternatives

- **Keep the switch, 3D by default:** the toggle "isn't intuitive", and two views mean two
  of every feature.
- **Delete the map:** then a device without WebGL 2 shows nothing. Its code costs little to
  keep (about 13 KB of the page), and doubles as the fallback's test.
- **The map as the loader while three.js arrives:** a flash of a different picture before
  the real one; a short line of text is calmer.
