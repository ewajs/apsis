# Pictures

Each mission's story ("Más sobre la misión"), and the Sun's and each planet's card, has a
row of three or four pictures; a tap
opens one large, with its caption, credit and licence (ADR 0017). Code:
`data/gallery.yaml` (what to show), `scripts/gallery/` (the pipeline), `public/gallery/`
(what it built), `src/core/gallery.ts` (the index and the licences allowed),
`src/ui/image-viewer.ts` (the viewer), `src/ui/mission-card.ts` and `src/ui/object-card.ts`
(the thumbnails).

| The story, on a phone           | The viewer, on a phone              | On a desktop                           |
| ------------------------------- | ----------------------------------- | -------------------------------------- |
| ![Card](gallery-card-phone.png) | ![Viewer](gallery-viewer-phone.png) | ![Desktop](gallery-viewer-desktop.png) |

## Adding or changing pictures

1. Find the picture on the agency's own gallery: NASA's image library
   (images.nasa.gov, whose API answers `images-api.nasa.gov/search?q=…`), ESA's
   multimedia (esa.int, each picture's page lists "Credits" and "Licence"), ESA/Webb or
   ESA/Hubble.
2. Check its licence on that page. NASA's: no copyright, credit as given ("NASA/Bill
   Ingalls", "NASA/JPL-Caltech"); avoid NASA pages that credit someone else under their
   own terms (JunoCam pictures processed by citizen scientists often are CC BY or
   CC BY-NC-SA). ESA's: only "CC BY-SA 3.0 IGO", or a credit line that says so;
   "ESA Standard Licence" alone is not enough. ESA/Webb and ESA/Hubble: CC BY 4.0.
   Leave out photos whose subject is a person.
3. Add it to the mission in `data/gallery.yaml`: `page` (that page), `url` (the direct
   download: NASA's `…~orig.jpg`, or `…~large.jpg` where the original is a TIFF; ESA's
   "Image Source File" link), `credit` exactly as asked, `licence`, and `caption` in
   Spanish (Rioplatense) and English. One sentence, with a date and place where it helps.
   An old scan framed in a flat border (Pioneer's) takes `trim: true`: the border that
   matches its corner pixel is cut away before converting.
4. `npm run gallery` (or `-- --id juno`). It downloads what's new into
   `.cache/gallery/`, writes `public/gallery/<id>/<name>.webp` (at most 1600 px) and
   `<name>-thumb.webp` (a 320 px square from the middle), the index and `CREDITS.md`,
   and removes a mission's pictures that left the list.
5. Look at the thumbnail: a picture whose subject is off-centre may need another
   choice. `npm test` checks the list against the catalogue and that `public/gallery/`
   matches it.

A file's name is the start of a hash of its source address (and `trim`), so the service worker can
keep it forever: a different picture gets a different name.

## In the app

- `main.ts` fetches `gallery/index.json` the first time any card shows (`loadGallery` in
  `data/load.ts`, which makes the paths full URLs). A mission's card is handed its
  pictures; an object's come joined to it (`linkCatalogue`, [objects.md](objects.md)).
- The card lists the thumbnails in its story as buttons, each with the caption as the
  picture's alternative text, `loading="lazy"`: a hidden story (a phone, before "More")
  fetches nothing.
- A tap calls `open(i)` on the card's `image-viewer`: a native modal `<dialog>` over the
  whole screen, so focus moves into it, the page behind is inert and Escape closes it.
  It renders the large picture only while open; the arrows, ← and → or a sideways swipe
  of 50 px step through, wrapping around. Closing gives focus back to the thumbnail
  that opened it (found through the shadow roots).
- The credit links to the source page, and a Creative Commons licence to its text
  (`LICENCES` in `core/gallery.ts`).
- The service worker caches each picture the first time it's seen (`apsis-gallery`,
  `CacheFirst`, up to 200), never ahead (`vite.config.ts`).

## Which missions, and why not the rest

All catalogue missions have pictures except **Tiangong** (China's space agency publishes
no terms that allow it) and **Hope** (the Emirates Mars Mission publishes images without
a licence), **Hayabusa2** and **Akatsuki** (JAXA's terms forbid any change to its pictures, and
resizing and cropping a thumbnail are changes) and **Hera** (all but one of ESA's Hera
pictures are under its standard licence). ExoMars TGO has three: ESA's launch and clean-room photos are under its
standard licence. Rosetta, BepiColombo and Mars Express have no launch photo for the same
reason; their galleries are artist's impressions and their own pictures. OSIRIS-REx's capsule
recovery photos are left out (people are their subject). Solar Orbiter has three (ESA's artist's
impressions of it are under its standard licence; its own Sun is CC BY-SA). Pioneer 11 has three: NASA's
library has no Saturn picture of its own that we found.

The Sun and the planets have three each (step 9.2), NASA's but for two of Uranus's,
ESA/Webb's (CC BY 4.0): Voyager 2's are its only close-ups, and the one Voyager picture not
already in its mission's gallery is a thin crescent. A picture can't appear twice in the
list, so the planets' are others than those in their missions' galleries.

27 moons and small bodies have three each too (step 9.5), all NASA's, from Voyager, Galileo,
Cassini, Dawn, New Horizons, Mars orbiters, Perseverance and Artemis II. None yet for Hydra,
Oberon, Proteus, Psyche, Didymos, Bennu, Ryugu, Apophis, 67P or Arrokoth: NASA's library
has no three pictures of each under its own terms (Rosetta's of 67P are ESA's, Ryugu's
JAXA's). `npm run coverage` lists them.
