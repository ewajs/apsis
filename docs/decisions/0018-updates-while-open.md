# 0018. Updates while open: at a safe moment, then a reload that says so

- Status: Accepted (taken unsupervised, 2026-11-28). Amends ADR 0007 on how a new
  version applies.
- Date: 2026-11-28

## Context

ADR 0007 had a new version install in the background and "apply on the next launch"
(`registerType: 'autoUpdate'`). In practice it applied halfway: the new service worker
took charge at once (`skipWaiting`, `clientsClaim`) and threw away the old precache,
while the open page went on running the old build. Nothing reloaded it or said
anything, and updates were looked for only on a navigation, which an installed app
seldom makes. So after each release the owner had to close and reopen the app, and
sometimes loading failed once or twice in between: the 3D view's code (`scene/*`) loads
on demand, and the old page asked for hashed files that no longer existed anywhere.

Grama (the owner's other PWA) solved the same thing (its D49 and D78); this is a
simpler cut of it, since Apsis has no game to finish and keeps its whole state in the
address.

## Decision

- **The new version waits** (`registerType: 'prompt'`; `virtual:pwa-register`'s
  `registerSW`, wired in `main.ts`). The old page keeps the old worker and its precache,
  so everything it loads later still exists.
- **The open app asks for one** every 30 minutes and whenever the page comes back on
  screen (`registration.update()`, `UPDATE_CHECK_MS`).
- **It takes over at a safe moment** (`updateNow` in `core/updates.ts`, pure): on
  screen, and either the page has just come back from being hidden and nobody has
  touched it since, or nothing (touch, mouse, wheel, key) for a minute
  (`UPDATE_IDLE_MS`) while time isn't playing at speed. Never while something is under
  way that the address can't bring back: a finger or button held down (a drag, the time
  slider), a camera flight, a close-up, the WebXR tabletop, or while Quick Look or Scene
  Viewer has the screen (from the tap until the visitor is back; the return from one
  isn't a safe moment by itself, the idle minute counts from there).
- **Then the page reloads where it was.** The address now follows the view and the
  playing speed as well as the instant and the selection (`t`, `play`, `view`,
  `focus`), and is written once more just before the reload.
- **The new page says so**: "Apsis se actualizó · v0.8.0", in the usual notice, from a
  one-use flag in `sessionStorage` (tab-local, written just before the reload).
- **A safety net**: if a lazy file fails anyway (`vite:preloadError`: a page that opened
  before any worker, or a version another tab let in), the page reloads once.
- **Apsis never reloads itself in a loop**: at most once per tab every ten minutes
  (`reloadAllowed`, `RELOAD_GAP_MS`), from a time stamp in `sessionStorage`. Within it, an
  update waits, and a missing file fails as before (the map, and a notice saying 3D
  can't start).
- The first visit's worker still takes the page at once (`clientsClaim`), as before.

## Reasons and alternatives

- **Why not ask** ("there's a new version: reload?"). Nothing in Apsis is worth asking
  about: a reload brings the visitor back to the same instant, view and selection. A
  prompt is one more thing to read and dismiss.
- **Why not reload at once** when a version arrives. It would cut a drag, a flight or
  an AR session short, and the 3D view takes seconds to come back.
- **Why not leave it to the next launch.** An installed app on a phone is rarely closed:
  "the next launch" could be days away, and that is the bug this fixes.
- **Simpler than Grama.** No pending writes to settle, no destinations to hand over,
  no blocking of input during activation: the state is the address.

## What a reload loses

What isn't in the address: the map's pan and zoom, the 3D camera's angle (it flies to
the selection again), each view's scale setting, a picture open in the viewer. A
close-up blocks the update instead, since leaving it is the visitor's call.

## Revisit

If visitors say a reload surprised them (for instance, while reading a mission's story
for over a minute without touching), raise `UPDATE_IDLE_MS` or count more as busy.
