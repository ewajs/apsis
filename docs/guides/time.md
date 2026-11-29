# Time

How the displayed instant is chosen and how it moves: now, a moment from a link, or
playing forwards and backwards. Code: `src/core/playback.ts` (pure),
`src/core/speed.ts` (the speed slider, pure), `src/time/controller.ts` (the clock),
`src/ui/time-slider.ts` (the time bar),
`src/main.ts` (the wiring). Decision: ADR 0011.

| The time bar on a phone            | On a desktop, in 3D                    |
| ---------------------------------- | -------------------------------------- |
| ![Time bar, phone](time-phone.png) | ![Time bar, desktop](time-desktop.png) |

## Going back

The archive holds every planet from 1972 and every mission in the catalogue from
launch (Cassini from 1997 to its end in 2017), so the slider reaches back to
1 January 1972, the year Pioneer 10 left. Until step 8.1 it began in 1977, with the
Voyagers.

| 5 March 1979: Voyager 1 at Jupiter              | 1 July 2004: Cassini arrives at Saturn               |
| ----------------------------------------------- | ---------------------------------------------------- |
| ![Voyager 1 at Jupiter, 1979](history-1979.png) | ![Cassini arrives at Saturn, 2004](history-2004.png) |

## One owner

Every view takes the instant as an input (`time` on the map and the scene, in TDB
seconds); none of them reads the clock. One `TimeController`, created in `main.ts`,
owns the instant and how it moves, and calls back on every change. `main.ts` converts to
TDB (`tdbSecondsFromUtcMs`) and hands the result to both views.

## Playback, pure

`Playback` is three numbers' worth of state:

- `instantMs`: the instant shown, UTC ms since 1970, as the clock counts;
- `rate`: simulated seconds per real second: `0` paused, `1` real time, `86 400` a day
  per second (`SPEEDS` names real time, a minute, an hour, a day, a week, a month and a
  year), negative backwards; any rate in between too (the speed slider's);
- `live`: whether it follows the clock ("now").

`advance(playback, elapsedMs, nowMs, range)` moves it on by some real time: live, it's
just the clock's reading; playing, the instant moves by `rate × elapsed`, and when it
reaches the edge of the data it **pauses there** instead of running into dates with
nothing to show. A paused instant, or one asked for in a link, is left alone even
outside the data (`?t=1990-01-01` shows "no data for this date").

## The clock, at the edge

`TimeController` drives `advance` with the real clock, as cheaply as each state allows:

| State         | Ticks                                  |
| ------------- | -------------------------------------- |
| Following now | once a second (spacecraft barely move) |
| Playing       | every frame (`requestAnimationFrame`)  |
| Paused        | not at all                             |

`play(rate)`, `pause()`, `seek(instant)` and `goLive()` are what the time bar calls.
`range` is set once the index is known: from 1 January of the first year with data
(archived or live) to the end of the live window, 10 years ahead (ADR 0022; two minutes
early, clear of the last sample whatever the TDB/UTC offset). Years load as the instant needs them (see
[data.md](data.md)).

## The address bar

While the instant isn't "now", `?t=2026-12-03T16:15Z` in the address follows it (at
most twice a second while playing, minute precision), so any moment can be shared or
reloaded; following now, `t` disappears. `?play=day` (or `minute`, `hour`, `week`,
`month`, `year`; `-day` backwards) starts playing from the link, and is there while it
plays at one of those speeds, so a reload (an update's, ADR 0018) carries on playing. A
speed between detents isn't written: a reload comes back paused there.

## The time dock

`<time-slider>` floats at the bottom of the view (ADR 0012): full width on a phone,
centred on a desktop. It shows and emits, and owns nothing but the pace you chose;
`main.ts` turns its intents into controller calls.

- **The scrubber**, a native `<input type="range">` styled thin, over the span with
  data, a minute per step: keyboard and screen readers work out of the box. Dragging
  pauses at the dragged instant. A small Sun-coloured mark shows today on it.
- **Play / pause.** Play starts at a speed suited to what's in view (below).
- **The date**: "23 nov 2026 · 20:32" (`formatInstant` in `ui/format.ts`): day, short
  month, year and 24-hour time in that order in both languages, in the visitor's time
  zone, with even-width digits and its own reserved width, so nothing around it moves
  as it plays. Above it, a small "En vivo / Reproduciendo / Pausado".
- **Ahora / Now**, highlighted while following the clock.
- **The speed slider** (step 10.3), on a row of its own on a phone, beside the date
  wider: speed and direction in one control, with the speed it's at beside it ("1 día/s",
  "← 3,5 h/s", "Pausa"). Moving it changes the speed at once; the middle pauses.

## The speed slider

Until v0.9 the speed was a menu of seven paces. The owner preferred a slider, and one
that spans real time to a year a second can't be linear: real time would be a sliver at
one end. So each side is **logarithmic** (`core/speed.ts`, pure, tested):

```text
 ←1 año/s … ←1 día/s … ←tiempo real ‖ pausa ‖ tiempo real … 1 día/s … 1 año/s
−1                                    0                                     1
```

- Positions run from −1 to 1; within `PAUSE_ZONE` (0.06) of the middle, time pauses.
- Past it, `side` runs from 0 (real time) to 1 (a year a second) and the rate is
  `year ** side`: equal distances multiply the speed by equal factors, so a minute, an
  hour, a day and a week a second each get room.
- **Detents** at real time, 1 min/s, 1 h/s, 1 día/s, 1 semana/s, 1 mes/s and 1 año/s,
  marked under the track. Within `SNAP` (2.5% of the slider) of one, the rate is the
  detent's and the thumb jumps onto it, so a detent is found by feel; the speeds between
  stay reachable. `rateAt` and `positionOf` turn positions into rates and back.
- **The keyboard** steps from detent to detent, through the pause (`stepRate`), and the
  slider's `aria-valuetext` says the speed, so a screen reader hears "1 semana/s", not a
  number. The speed beside the slider is hidden from it, for not saying it twice.
- `formatRate` (`ui/format.ts`) writes a speed in the largest unit it reaches: days and
  up in words (Intl's: "3,5 semanas/s"), below in SI symbols ("5 h/s", "12 s/s").

### Where play starts

The play button asks for "the speed suited to what's in view" (`time-play` with `null`);
`main.ts` answers with `suggestedRate(period)`: one round of what the camera centres on
about its parent in about ten seconds (`ORBIT_PLAY_SECONDS`), rounded down to a detent.

| Focus            | One round        | Plays at   |
| ---------------- | ---------------- | ---------- |
| The ISS          | 92 min           | 1 min/s    |
| Io               | 42 h             | 1 h/s      |
| The Moon         | 27 days          | 1 día/s    |
| The overview     | Mercury, 88 days | 1 semana/s |
| Earth            | a year           | 1 mes/s    |
| Jupiter, Voyager | 12 years, never  | 1 año/s    |

The period (`periodOf` in `main.ts`) comes from a satellite's CelesTrak mean motion, a
moon's or an orbiter's track (its mean motion), or else the two-body orbit around the Sun
of the body's position and velocity (`orbitalPeriod`, vis-viva); an escape has none, and
plays at the fastest. A speed already running is never changed: choosing another body
while playing leaves it, and so does the slider's own choice.

The controls are disabled until the data (and so its span) has arrived.
