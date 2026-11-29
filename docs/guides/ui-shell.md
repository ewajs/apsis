# The UI shell: Lit, two languages and the installable app

How the page starts, how components get their text in two languages, and how the app
installs and works offline. Code: `src/main.ts`, `src/ui/`, `src/i18n/`,
`vite.config.ts`, `scripts/icons.ts`.

## The frame

| Phone (until v0.9)        | The info panel          | Desktop, 3D                   |
| ------------------------- | ----------------------- | ----------------------------- |
| ![Phone](frame-phone.png) | ![Info](frame-info.png) | ![Desktop](frame-desktop.png) |

The look is "Glass" (ADR 0012, after gravitas): the view (3D, or the map where 3D can't
start, ADR 0021) fills the screen and every control floats over it.

- `apsis-app` lays them out: the name top left, then the picker
  ([selection.md](selection.md); on phones the picker alone); `language-switch` and the
  info button top right; a notice (`role="status"`) under them; `view-tools` (the tool
  column, below them on the right: zoom in and out with a mouse, home, the top view, and a
  menu, `⋯`, with the scale and the AR tabletop); the time dock at the bottom; `info-panel` (a native modal
  `<dialog>`: credits, data date, version) on demand.
- Shared styles are in `ui/glass.ts` (`.glass` panels, `.pill`s, `.icon-button`s), icons
  in `ui/icons.ts`; colours, fonts and the glass come from tokens in `styles.css`, with
  solid panels under `prefers-reduced-transparency`.
- `--hud-top/right/bottom/left` say how much room the floating controls take at each
  edge (below 760 px wide the time dock has a row more, for the speed, and
  `--hud-bottom` grows with it); the 2D map reads them and centres itself in what's left (narrow screens let the
  tool column float over the map's edge; short ones let the map run up between the top
  pills).
- **The tool column** (step 10.2) holds what's used often and puts the rest in a menu, so
  it covers little of the view: on a phone, home, the top view and `⋯`. Its + and − show
  only where the pointer is fine (`@media (pointer: coarse)` hides them): a touch screen
  pinches, and the buttons only covered labels. The menu is a native popover (as the
  picker's list: outside taps and Escape close it), with "Tamaños reales" ("Distancias
  reales" on the map) as a `menuitemcheckbox`, ticked while on, and "El sistema solar en
  tu mesa (RA)" where the phone can. Choosing an item closes it; the notice says what
  changed. `--tools-top` and `--tools-width` in `styles.css` place it, and the notice
  keeps clear of it.
- Gestures: the map and the 3D canvas take every touch themselves (`touch-action:
none`); the rest of the page is `touch-action: manipulation` (on `:root`, which every
  element is held to), so a double tap never zooms the page. It used to: two quick taps
  on "+" zoomed it, and every pinch from there went to the view under the fingers, with
  the controls out of reach. A pinch on the controls or a card still zooms the page, for
  reading: the viewport doesn't forbid it.
- Inter and Space Grotesk are self-hosted (`@fontsource-variable/*`, imported in
  `main.ts`); only the Latin files are precached.

## Start-up

`index.html` holds no content, only a `<noscript>` line and the module script.
`src/main.ts` then:

1. loads `src/ui/styles.css` (design tokens and page-wide styles);
2. picks the language: a choice saved in `localStorage` wins, otherwise Spanish for
   any Spanish browser language and English for the rest (`pickLocale`, tested);
3. loads that language's text (`setLocale`), sets `<html lang>`, and puts
   `<apsis-app>` in the page, and starts the 3D view (the map where it can't start).

Storage and `navigator.languages` are touched only in `main.ts`; `pickLocale` takes
them as arguments, so it stays a plain function with unit tests.

## Lit components

A Lit component is a standard custom element: a class that extends `LitElement`,
registered under a tag name (`@customElement('apsis-app')`). Three ideas carry most of
the weight:

- **Reactive properties.** `@property() locale` declares a property that re-renders the
  component when it changes. `main.ts` sets `app.locale = 'en'` and Lit does the rest.
- **`render()` returns a template**, written with the `html` tag. Lit remembers which
  parts are dynamic (`${…}`) and updates only those. `.locale=${…}` sets a property
  on a child, `@click=${…}` adds a listener, and plain `attr=${…}` sets an attribute.
- **Shadow DOM.** Each component's markup and `static styles` live in their own shadow
  root, so its CSS can't leak out and the page's CSS can't leak in. The exception is
  CSS custom properties: `var(--color-text)` inside a component reads the token set on
  `:root` in `styles.css`. That is how one set of tokens styles every component.

Data goes down as properties and comes up as events: `<language-switch>` doesn't
change the language. It fires `locale-change`, which bubbles out of the shadow roots
(`composed: true`) to `main.ts`, which switches the language, saves the choice and
sets `locale` back down. One owner for each piece of state.

The decorators (`@customElement`, `@property`) are TypeScript's older
"experimental" decorators, as in gravitas; `tsconfig.json` turns them on, together
with `useDefineForClassFields: false` so class fields don't hide Lit's accessors.

## Two languages

Player-facing text is written in Spanish inside `msg()`, each with a stable id:

```ts
msg('¿Dónde están ahora?', { id: 'tagline' });
```

`src/i18n/locales/en.ts` maps every id to its English text. `@lit/localize` runs in
_runtime_ mode: switching languages loads `en.ts` (a separate small chunk) and
re-renders every component that called `updateWhenLocaleChanges(this)` in its
constructor. No reload, and no state lost.

`tests/i18n.test.ts` reads every `msg()` id in `src/` and fails if English is missing
one, has one that no longer exists, or has an empty text. To add a string: write it in
Spanish with a new id, then add the id to `en.ts`.

Language names in the switch (`Español`, `English`) are not translated on purpose:
each is shown in its own language, so a visitor finds theirs whatever is showing.

## Installable and offline

`vite-plugin-pwa` writes three things into the build:

- `manifest.webmanifest`: name, colours and icons, which make the app installable;
- `sw.js`: a service worker that precaches the app shell (HTML, JS, CSS, icons);
- the code that registers it, which `main.ts` imports (`virtual:pwa-register`).

The service worker answers the shell's requests from its cache, so the app opens
offline after the first visit. Data is cached separately, at runtime, so the daily
data refresh doesn't count as an update (ADR 0007).

### Updates while open

A new deployment installs in the background and **waits** (`registerType: 'prompt'`):
the open page keeps the old worker, whose precache still has every file the old code
may load later (the 3D view's, say). `main.ts` then does three things
([ADR 0018](../decisions/0018-updates-while-open.md)):

1. **Asks for a new version** every 30 minutes and whenever the page comes back on
   screen (`registration.update()`).
2. **Waits for a safe moment**, which `updateNow` in `core/updates.ts` decides from what
   `main.ts` saw: the page has just come back on screen and nobody has touched it, or a
   minute has gone by without input while time isn't playing at speed; never during a
   drag, a camera flight, a close-up or AR. It checks every five seconds while a
   version waits, and on every return.
3. **Lets it take over and reloads** (`applyUpdate()`, then the worker's
   `controllerchange`). The address already says where the visitor was (`t`, `play`,
   `view`, `focus`), so the reload comes back there, and a flag in `sessionStorage`
   makes the new page say "Apsis se actualizó · v…" once.

If a lazy file is missing anyway (`vite:preloadError`), the page reloads once. Apsis
reloads itself at most once per tab every ten minutes (`reloadAllowed`), so neither can
loop.

To try an update by hand: build, serve with `npm run preview`, open the page, build
again with another version in `package.json`, and wait a minute, or switch tabs and
back.

The browser tests check the manifest and its icons load, the app opens with the network
off, the notice after an update's reload, and the one reload when the 3D code is gone.

## The icon

`scripts/icons.ts` draws the icon from a few numbers (orbit size, eccentricity, trail
length and fade) and the colours in `styles.css`, then renders the PNG sizes with
Playwright's Chromium. Run `npm run icons` after changing any of them; the outputs in
`public/` are committed. The favicon is a separate, simpler drawing, because the
fine lines of the full icon disappear at 16 px.
