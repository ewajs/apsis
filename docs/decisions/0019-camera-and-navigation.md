# 0019. The camera turns with what it follows; going back is explicit

- Status: Accepted (designed with the owner, taken unsupervised, 2026-11-29). Amends ADR
  0004 (the floating origin) and the flights of step 4.1.
- Date: 2026-11-29

## Context

The 3D camera orbits the focus at the origin (ADR 0004) and travels with it, but until
v0.7.5 it never turned: its axes stayed fixed to the stars. Whatever the focus circles
then swings round the view as the focus goes round it. Following Io, Jupiter wheels
past every 42 hours; following the ISS at a day a second, Earth whirls fifteen times a
second; centred on a planet, the Sun drifts across the sky over the months. The owner:
"it doesn't follow the secondary body of the pair; navigation is uncomfortable".

The genre's familiar answer (NASA's Eyes on the Solar System) is a camera that goes
round with the pair: the parent stays put in the view, the stars drift instead.

## Decision

- **Every focus has a parent it turns with:** a moon its planet; an orbiter its planet
  while its track covers the instant; a satellite Earth; a planet, a small body or a
  spacecraft in cruise the Sun. The Sun turns with nothing: the stars.
- **The pair's frame** (`pairFrame`, `core/frames.ts`): x from the parent to the focus,
  z square to the plane of their relative motion (`r × v`), y = z × x. In it the parent
  never moves and the orbit's plane stays level, at any speed. z is flipped to the side
  of the plane nearer ecliptic north, so a retrograde moon (Triton, Phoebe) isn't seen
  upside down; with no plane to go by (moving straight at the parent), z is ecliptic north
  made square to x. The motion comes from two positions a minute apart (`PAIR_STEP_S`),
  so anything the scene can place has a frame.
- **The world turns, not the camera.** Everything in space sits in one `THREE.Group`
  turned into the pair's frame each frame; the camera and `OrbitControls` stay outside,
  in the turning frame, untouched. Seen from the camera that's the same as turning the
  camera with the pair, and the visitor's own orbiting with a finger (OrbitControls'
  state) carries on on top of it. The stars are in the group too, so they drift.
- **The pair in view, not always the nearest one.** Seen from far beyond a pair, turning
  with it only spins everything else: zoomed out from Io to the whole solar system, the
  planets would wheel round every 42 hours. So the camera turns with the first pair up
  the chain (Io–Jupiter, then Jupiter–Sun) that spans at least a twentieth of its
  distance (`PAIR_SPAN`, `pairInView`); past every pair, with the stars.
- **Changes of pair without a flight don't move the view.** When the pair changes under
  the camera (zooming past `PAIR_SPAN`, an orbiter arriving at its planet), the new frame
  is taken over as the world stands (`#standing`), so from then on it simply goes round
  with the new pair, without a jump or a swing.
- **A flight levels the view.** A flight turns the world, at its own pace, to the plain
  frame of the pair it ends with (chosen at its end distance): the orbit's normal up.
  Where it ends is worked out in space as before (a planet's direction kept as the camera
  had it, a spacecraft's neighbourhood, a satellite's lit side, a close-up's sunlit side)
  and put into that frame. Back at the Sun the stars' frame is the plain one, so the
  overview is always the same way up.
- **No toggle for now.** Fixed to the stars was the old behaviour and isn't on offer.

### Navigation

Until v0.7.5 "nothing selected" meant "the camera on the Sun": the card's ×, the picker's
× and (through them) any way of clearing sent the camera back to the Sun.

- **Selected and centred are two things.** Closing the card clears the selection (card,
  ring, bold label); the camera stays centred where it was.
- **Going back is explicit:** the tool column's home button, which in 3D flies the camera
  back to the Sun's overview, as it first opened.
- **A tap on empty space does nothing,** on the map and in 3D. A pinch is never a tap.
- **`focus` in the address is what the camera centres on,** and what's selected when a
  link opens. A closed card comes back on a reload: one parameter, not two, for a state
  that matters little.
- **The selection's label always shows,** even over its planet's disc.
- **One level up, on the card:** the planet a moon, a satellite or an orbiter circles, or
  "Sistema solar" (the overview, nothing selected) for the rest.

## Consequences

- Following the ISS, Earth stays in one place on screen at any speed; its lit side, the
  stars and everything else turn instead (fifteen turns a second at a day a second: what
  turning with the station means).
- Centred on a planet, the Sun stays on the same side: its day and night hold still.
- A polar orbiter (Juno, Mars Reconnaissance Orbiter) is seen with its orbit level, so
  its planet's poles are to the sides and its equator upright, and the planet turns over
  once an orbit. That's the cost of keeping the planet still; zoomed out, or from its
  neighbourhood, the camera turns with the planet and the Sun again.
- Labels, distances and taps go through the turn: `#project` and `#eye` in the scene.
- A link opens the same view: the frame depends on the instant and the focus, not on
  what the visitor did before.

## Alternatives

- **Turning the camera** (rotating its offset by the frame's change each frame, and
  OrbitControls' up with it): the same view, but OrbitControls keeps its own up and
  spherical state, which would have to be rotated too, and an up that changes under it
  tilts the camera.
- **Up always ecliptic north, x towards the parent:** the planets stay upright, but the
  frame breaks over a parent's pole, where a polar orbiter passes every orbit.
- **The nearest pair at any distance:** simpler, but zoomed out from a moon or an orbiter
  the whole solar system wheels round with it.
- **A blended turn when the pair changes without a flight:** tried first; zooming past
  `PAIR_SPAN` then swung the view round by up to half a turn.

## Revisit when

Guided tours (step 13.1) want a camera fixed to the stars, or to a body's surface.
