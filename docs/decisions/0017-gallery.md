# 0017. Mission pictures: a hand-picked gallery, converted once and committed

- Status: Accepted (taken unsupervised, 2026-11-28).
- Date: 2026-11-28

## Context

A card tells what a mission is for; a few pictures show it: the spacecraft as it flies,
in the clean room, its launch, its most famous picture. They have to be free to show
with credit in an open-source app, light on a phone, and work offline once seen, like
the rest of Apsis.

## Decision

- **Three or four pictures per mission, picked by hand** in `data/gallery.yaml`: the page
  that states each one's credit and licence, a direct download of the original, the
  credit as the source asks, the licence and a caption in both languages (also the
  alternative text).
- **Only licences that clearly allow it,** checked per picture: NASA's (no copyright;
  NASA credited), ESA's only where the page says CC BY-SA 3.0 IGO (not "ESA Standard
  Licence"), and ESA/Webb's and ESA/Hubble's CC BY 4.0. `core/gallery.ts` refuses any
  other, so a slip in the data can't ship. Missions with no picture under such terms get
  none: Tiangong (China's space agency states none), Hope (the UAE's mission publishes
  images without a licence), Hayabusa2 and Akatsuki (JAXA allows educational use but no change to a
  picture, and resizing or cropping is one) and Hera (ESA's standard licence, all but
  one).
- **Converted once by `npm run gallery`,** committed: a WebP at most 1600 px on its
  longer side (quality 80) and a 320 px square thumbnail (its middle), named after a hash
  of the source address. About 125 KB a picture and 9 KB a thumbnail (12 MB for
  the first 83). The downloads are cached in `.cache/gallery/` and never committed.
  `public/gallery/CREDITS.md` is written beside them.
- **Lazy all the way:** the small index loads the first time a mission's card shows; the
  thumbnails (`loading="lazy"`) only when the story shows (behind "More" on a phone);
  a large picture only when opened. The service worker never precaches them and keeps
  each one seen (`CacheFirst`, at most 200): a name never changes content, so there's
  nothing to revalidate.
- **The viewer is a native modal `<dialog>`,** like the info panel: focus and the inert
  page come with it, Escape closes it. Arrows, the keyboard or a swipe step through.

## Alternatives

- **Hotlinking the agencies' files:** nothing to commit, but megabytes per picture on a
  phone, no offline, and links that move.
- **Fetching at build time** (as the data is): the build would depend on several more
  hosts; pictures don't change, so once is enough.
- **Wikimedia Commons as the source:** convenient metadata, but a copy of a copy; the
  agencies' own pages are what states the licence.
- **ESA's standard-licence pictures** (most launch and clean-room photos): their terms
  are for media and education, with conditions an app would have to read case by case.
  Left out.

## Revisit when

A mission's only good pictures are under other terms (JAXA's, CNSA's), or the owner's
polish of the viewer wants zoom or captions over the picture.
