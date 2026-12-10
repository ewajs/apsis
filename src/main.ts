/**
 * Wires the app together: picks the language, shows the shell and the 3D view (the 2D map
 * where 3D can't start), loads the data, and keeps the displayed instant moving. Storage,
 * the clock, the address bar and the browser's language preferences are touched only here
 * (the edges, ADR 0001).
 *
 * Address parameters, for links and tests: `t=2026-12-03T16:15Z` (show that instant,
 * paused), `play=day` (play at a named speed: `minute`, `hour`, `day`, `week`, `month`, `year`;
 * `-day` backwards), `focus=juno`
 * (what the 3D camera centres on, and what's selected when the page opens; ADR 0019),
 * `view=2d` (the 2D map instead of 3D: the fallback, on purpose), `backend=webgl2` (force
 * the 3D fallback). The address follows the first three as they change, and keeps
 * `view=2d`, so a reload comes back to the same place (an update's, ADR 0018).
 */
import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import './ui/styles.css';
import { localized, pickLocale, setLocale, type Locale } from './i18n/localization.ts';
import {
  findObject,
  linkCatalogue,
  type Objects,
  type Positions,
  type SpaceObject,
} from './core/objects.ts';
import { COLORS, RING_TEXTURES, TEXTURES } from './core/looks.ts';
import { ROTATION } from './core/rotation.ts';
import { SPEEDS, type Playback, type Speed } from './core/playback.ts';
import { parseInstant, tdbSecondsFromUtcMs, utcMsFromTdbSeconds } from './core/time.ts';
import { TimeController } from './time/controller.ts';
import {
  ChunkStore,
  loadCatalogue,
  loadGallery,
  loadBodyAr,
  loadModels,
  loadShapes,
  type Catalogue,
} from './data/load.ts';
import { instantWithData } from './core/catalogue.ts';
import { cardView, type CardView } from './core/card.ts';
import { earthOrbitFacts, factsAt } from './core/facts.ts';
import {
  coastingAtTime,
  positionAt,
  SATELLITE_DAYS,
  trackOffset,
  trackSampleAt,
  velocityAt,
} from './core/positions.ts';
import { elementsFromState, sampleOrbit } from './core/elements.ts';
import { GM, orbitalPeriod, type Coast } from './core/two-body.ts';
import { suggestedRate } from './core/speed.ts';
import { EARTH_MU, gpEpochMs } from './core/earth-orbit.ts';
import { subtract, type Vector3 } from './core/math.ts';
import {
  arFile,
  arSizes,
  quickLookHref,
  sceneViewerUrl,
  type ArOffer,
  type ArSize,
} from './core/ar.ts';
import { stateFromChunks } from './core/interpolate.ts';
import { pickerEntries } from './ui/body-picker.ts';
import { registerSW } from 'virtual:pwa-register';
import { reloadAllowed, UPDATE_CHECK_MS, updateNow } from './core/updates.ts';
import { yearsToLoad } from './core/loading.ts';
import type { MapBody } from './map/solar-map.ts';
import type { SolarScene } from './scene/solar-scene.ts';
import {
  appUpdated,
  arOffline,
  arRoomNote,
  arSizeNotes,
  closeLabel,
  dataFailed,
  scaleNote,
  sceneFailed,
  sceneLabel,
  sceneLoading,
  smallBodyClass,
} from './ui/messages.ts';
import { partTexts, type PartText } from './ui/parts.ts';
import { openInQuickLook } from './scene/quick-look.ts';
import { trailPoints } from './core/trails.ts';
import type { TableBody } from './scene/tabletop.ts';
import type { View } from './ui/view-tools.ts';
import './map/solar-map.ts';
import './ui/apsis-app.ts';

const LOCALE_KEY = 'apsis.locale';
/** How long a passing notice (the scale just chosen) stays, in ms. */
const NOTICE_MS = 3_000;
/** How often, at most, the address bar follows the playing instant, in ms. */
const ADDRESS_EVERY_MS = 500;
const params = new URLSearchParams(location.search);
const app = document.createElement('apsis-app');
app.version = __APP_VERSION__;
const map = document.createElement('solar-map');
const sceneView = document.createElement('div');
sceneView.style.cssText =
  'position:relative;display:grid;place-content:center;min-height:0;color:var(--color-muted)';
// The 3D view is the view (step 10.1); the map only stands in where 3D can't start.
map.hidden = true;
/** `?view=2d`: the map on purpose (to compare, and for tests), not for want of 3D. */
const mapAsked = params.get('view') === '2d';
app.append(map, sceneView);

let data: Catalogue | undefined;
/** Everything Apsis shows, linked (ADR 0020); empty until the data arrives. */
let objects: Objects = new Map();

/**
 * Links the objects again with what has arrived of their look (models, shapes) and
 * pictures: cheap, and each arrives once.
 */
function relink() {
  if (!data) return;
  objects = linkCatalogue(data.objects, {
    maps: TEXTURES,
    colors: COLORS,
    models,
    shapes,
    ar: bodyAr,
    ...(gallery && { gallery }),
  });
}

/** A body's mean radius, km, from the objects. Spacecraft: 0 (they're metres across). */
function radiusKm(id: string): number {
  const object = findObject(objects, id);
  return object && object.kind !== 'spacecraft' ? object.size.radiusKm : 0;
}

/** A planet's rings, if it has any to draw. */
function ringsOf(id: string) {
  const object = findObject(objects, id);
  return object?.kind === 'planet' ? object.rings : undefined;
}
/** The spacecraft models there are (ADR 0013), fetched once at start-up. */
const modelsBase = `${import.meta.env.BASE_URL}models/`;
const modelsLoading = loadModels(modelsBase);
let models: Awaited<typeof modelsLoading> = [];
/** The natural bodies' 1 m AR copies, by id (`npm run globes`): their real longest side. */
let bodyAr = new Map<string, number>();
void loadBodyAr(modelsBase).then((loaded) => {
  bodyAr = loaded;
  relink();
  showCard();
});
void modelsLoading.then((loaded) => {
  models = loaded;
  relink();
  showCard();
});
/** The irregular bodies' real shapes, fetched once at start-up (a small index). */
const shapesBase = `${import.meta.env.BASE_URL}models/bodies/`;
const shapesLoading = loadShapes(shapesBase);
let shapes: Awaited<typeof shapesLoading> = [];
void shapesLoading.then((loaded) => {
  shapes = loaded;
  relink();
  showCard();
});
/**
 * The pictures (ADR 0017), by object or mission id: the index is fetched the first time a
 * card shows, the pictures themselves only when the card's story does.
 */
let gallery: Awaited<ReturnType<typeof loadGallery>> | undefined;
let galleryLoading: Promise<void> | undefined;

/**
 * Which AR viewer this phone has (ADR 0014): Quick Look on an iPhone or iPad (Safari
 * says so through `rel="ar"`), Scene Viewer on Android; none elsewhere. `?ar=` forces
 * one, for tests.
 */
const arViewer = ((): 'quick-look' | 'scene-viewer' | null => {
  const forced = params.get('ar');
  if (forced === 'quick-look' || forced === 'scene-viewer') return forced;
  if (document.createElement('a').relList.supports('ar')) return 'quick-look';
  return /android/i.test(navigator.userAgent) ? 'scene-viewer' : null;
})();

/**
 * How this phone can show the solar system on a table (ADR 0014): Quick Look takes it
 * as a file made in the page; on Android, Scene Viewer can't, so WebXR shows it live,
 * where the browser offers AR. Asked without loading the 3D code.
 */
void (async () => {
  if (arViewer === 'quick-look') app.tabletop = true;
  else if (arViewer === 'scene-viewer') {
    app.tabletop =
      (await navigator.xr?.isSessionSupported('immersive-ar').catch(() => false)) ?? false;
  }
})();

/** Every body as it is at the shown instant, for the tabletop. */
function tableBodies(): TableBody[] {
  const tdb = tdbSecondsFromUtcMs(time.playback.instantMs);
  const bodies: TableBody[] = [
    {
      id: 'sun',
      kind: 'sun',
      at: [0, 0, 0],
      radiusKm: radiusKm('sun'),
      texture: TEXTURES.sun,
      rotation: ROTATION.sun,
    },
  ];
  for (const body of data?.index.bodies ?? []) {
    // At a table's scale a moon sits on its planet.
    if (body.kind === 'moon') continue;
    const chunks = store?.chunks.get(body.id) ?? new Map();
    const state = stateFromChunks(chunks, tdb);
    if (!state) continue;
    const at = [state[1], state[2], state[3]] as const;
    bodies.push(
      body.kind === 'planet'
        ? {
            id: body.id,
            kind: 'planet',
            at,
            radiusKm: radiusKm(body.id),
            texture: TEXTURES[body.id],
            orbit: data!.orbits.planets[body.id],
            rotation: ROTATION[body.id],
            rings: ringsOf(body.id),
          }
        : { id: body.id, kind: 'spacecraft', at, radiusKm: 0, trail: trailPoints(chunks, tdb) },
    );
  }
  return bodies;
}

// The tool column's AR tabletop: the solar system at the shown instant, on a table.
app.addEventListener('tabletop', () => {
  void (async () => {
    const { buildTabletop } = await import('./scene/tabletop.ts');
    const craftColor = getComputedStyle(document.documentElement).getPropertyValue('--color-craft');
    const table = await buildTabletop(
      tableBodies(),
      tdbSecondsFromUtcMs(time.playback.instantMs),
      `${import.meta.env.BASE_URL}textures/`,
      craftColor.trim(),
    );
    if (arViewer === 'quick-look') {
      const { openObjectInQuickLook } = await import('./scene/ar-export.ts');
      arHandedOff = true;
      await openObjectInQuickLook(table);
    } else {
      // The 3D view pauses while AR has the screen.
      scene?.stop();
      const { showInAr } = await import('./scene/tabletop-xr.ts');
      inAr = true;
      await showInAr(table, closeLabel(), () => {
        inAr = false;
        if (app.view === 'scene') scene?.start();
      });
    }
  })().catch((error: unknown) => {
    inAr = false;
    console.error(error);
  });
});

/**
 * On an iPhone, the selection's 1 m USDZ, fetched as soon as its card shows so "En tu casa
 * (RA)" opens at once (ADR 0014): whose it is, and the file as a blob URL once it has
 * arrived. One at a time. The service worker keeps the last few for offline. (On Android,
 * Scene Viewer fetches files itself: nothing to get ready.)
 */
let arReady: { id: string; href?: string } | undefined;

/** Starts fetching a 1 m USDZ (a spacecraft's or a body's), unless it's already on its way. */
function prepareAr(id: string) {
  if (arViewer !== 'quick-look' || arReady?.id === id) return;
  if (arReady?.href) URL.revokeObjectURL(arReady.href);
  const ready: { id: string; href?: string } = { id };
  arReady = ready;
  // A failure (offline, and not kept) leaves it unready: a tap says so, or downloads it.
  void fetch(arUrl(arFile(id, 'room', 'usdz')))
    .then((response) => (response.ok ? response.blob() : null))
    .then((blob) => {
      if (!blob || arReady !== ready) return;
      ready.href = URL.createObjectURL(new Blob([blob], { type: 'model/vnd.usdz+zip' }));
    })
    .catch(() => undefined);
}

/**
 * How this phone can show something in AR, in the sizes it's offered in (`arSizes`), with
 * what to expect of each: Scene Viewer's links, titled with the name and that, or Quick
 * Look's buttons. None without a viewer.
 */
function arOffer(
  id: string,
  name: string,
  sizes: ArSize[],
  notes: Partial<Record<ArSize, string>>,
): ArOffer | undefined {
  if (!arViewer) return undefined;
  prepareAr(id);
  if (arViewer === 'quick-look') return { viewer: 'quick-look', sizes };
  const href = Object.fromEntries(
    sizes.map((size) => [
      size,
      sceneViewerUrl(
        arUrl(arFile(id, size, 'glb')),
        `${name} · ${notes[size]}`,
        location.href,
        size,
      ),
    ]),
  );
  return { viewer: 'scene-viewer', sizes, href };
}

/** A spacecraft's AR file, as an absolute URL (AR viewers fetch it themselves). */
function arUrl(file: string): string {
  return new URL(`ar/${file}`, new URL(modelsBase, location.href)).href;
}

// The card's "En tu casa" on an iPhone: the AR copy, converted to USDZ, in Quick Look.
// (On Android, the card's link has already opened Scene Viewer.)
app.addEventListener('ar-view', (event) => {
  if (!selected) return;
  const id = selected;
  const size = (event as CustomEvent<ArSize>).detail;
  if (arViewer !== 'quick-look') {
    arHandedOff = true;
    return;
  }
  // Straight from the tap, nothing awaited, so Safari still counts it as the visitor's:
  // the 1 m file if it has arrived, else the file's address for Quick Look to download.
  if (size === 'room' && arReady?.id === id && arReady.href) {
    arHandedOff = true;
    openInQuickLook(arReady.href);
  } else if (!navigator.onLine) {
    say(arOffline());
  } else {
    arHandedOff = true;
    openInQuickLook(quickLookHref(arUrl(arFile(id, size, 'usdz')), size));
  }
});
let store: ChunkStore | undefined;
let scene: SolarScene | undefined;
let sceneStarting: Promise<SolarScene | undefined> | undefined;

async function showLocale(locale: Locale) {
  await setLocale(locale);
  document.documentElement.lang = locale;
  app.locale = locale;
}

app.addEventListener('locale-change', (event) => {
  const locale = (event as CustomEvent<Locale>).detail;
  localStorage.setItem(LOCALE_KEY, locale);
  void showLocale(locale).then(() => {
    scene?.setNames(names());
    scene?.setPartTexts(partNames());
    map.names = names();
    fillPicker();
    showCard();
  });
});

/** Each view's own scale setting: log or true distances; enlarged or true sizes. */
const trueScale: Record<View, boolean> = { map: false, scene: false };
let noticeTimer: ReturnType<typeof setTimeout> | undefined;
/** Says something briefly under the top controls. */
function say(text: string) {
  clearTimeout(noticeTimer);
  app.notice = text;
  noticeTimer = setTimeout(() => (app.notice = ''), NOTICE_MS);
}

app.addEventListener('true-scale-change', (event) => {
  const value = (event as CustomEvent<boolean>).detail;
  trueScale[app.view] = value;
  app.trueScale = value;
  if (app.view === 'map') map.scale = value ? 'linear' : 'log';
  else if (scene) scene.trueScale = value;
  say(scaleNote(app.view, value));
});

/** The selected body ('sun', a planet, a mission), or none: what the card describes. */
let selected: string | null = params.get('focus');
/**
 * What the 3D camera centres on, `?focus=` in the address: the last body selected, until
 * home takes it back to the Sun (`null`). Closing the card leaves it (ADR 0019).
 */
let centred: string | null = selected;

/**
 * Selects a body in every view, and the address follows. A mission picked at an instant
 * it has no positions for (Cassini today) takes time to the nearest one it has.
 * @param move Whether the views go to it: the 3D camera flies there, the map brings it
 *   to the middle. A tap on the map selects in place; at start-up, it's simply there.
 */
function select(id: string | null, move: 'fly' | 'jump' | 'stay' = 'fly') {
  const object = id ? findObject(objects, id) : undefined;
  const positions = object?.kind === 'spacecraft' ? object.mission.positions : undefined;
  const satellite = id ? data?.index.bodies.find((body) => body.id === id)?.satellite : undefined;
  if (satellite) {
    // Its orbital data holds for a few days (ADR 0016): far from them, back to its date.
    const epochMs = gpEpochMs(satellite);
    if (Math.abs(time.playback.instantMs - epochMs) > SATELLITE_DAYS * 86_400_000) {
      time.seek(epochMs);
    }
  } else if (positions && 'coverage' in positions) {
    // One that coasts on after its data (ADR 0022) is there after it too: only before
    // launch does time go to it.
    const coasts = data?.index.bodies.some((body) => body.id === id && body.coast);
    const instant = instantWithData(coverageOf(id!, positions.coverage), time.playback.instantMs);
    if (instant !== time.playback.instantMs && !(coasts && instant < time.playback.instantMs)) {
      time.seek(instant);
    }
  }
  selected = id;
  if (id) centred = id;
  app.selected = map.selected = id;
  scene?.select(id, move === 'fly');
  showCard();
  if (id && move !== 'stay') map.centreOnSelection();
  writeAddress(time.playback);
}
app.addEventListener('body-select', (event) => {
  // The picker's events reach here retargeted to the shell; the map's come from the map.
  const id = (event as CustomEvent<string | null>).detail;
  select(id, event.target === map ? 'stay' : 'fly');
});

/** The selection's card at the displayed instant: its distances, speed and story. */
function showCard() {
  const object = selected ? findObject(objects, selected) : undefined;
  if (!object || !store || !data) {
    app.card = undefined;
    return;
  }
  galleryLoading ??= loadGallery(`${import.meta.env.BASE_URL}gallery/`).then((loaded) => {
    gallery = loaded;
    relink();
    showCard();
  });
  const tdb = tdbSecondsFromUtcMs(time.playback.instantMs);
  const world = store.world;
  const at = positionAt(object.id, tdb, world);
  const velocity = velocityAt(object.id, tdb, world);
  const earth = positionAt('earth', tdb, world);
  // Computed from orbital elements when its track covers this instant (ADR 0015).
  const track = world.get(object.id)?.track;
  const computed = track !== undefined && trackOffset(track.chunks, tdb) !== null;
  const satellite = data.index.bodies.find((b) => b.id === object.id)?.satellite;
  const earthVelocity = velocityAt('earth', tdb, world);
  const view = cardView(object, time.playback.instantMs, {
    lang: app.locale === 'en' ? 'en' : 'es',
    position: at && velocity ? factsAt(at, velocity, earth) : null,
    computed,
    // Past `planFrom`, a mission's positions are its flight plan (ADR 0022).
    ...(object.kind === 'spacecraft' && {
      estimate: estimate(object.id, object.mission.positions, tdb),
    }),
    ...(satellite && {
      aroundEarth: {
        facts:
          at && velocity && earth && earthVelocity
            ? earthOrbitFacts(at, velocity, earth, earthVelocity)
            : null,
        periodSeconds: 86_400 / satellite.MEAN_MOTION,
        epochMs: gpEpochMs(satellite),
      },
    }),
  });
  const { model } = object.look;
  app.card = {
    view,
    ar: model
      ? arOffer(view.id, view.name, arSizes(model.lengthM, 'spacecraft'), arSizeNotes(model))
      : view.ar && arOffer(view.id, view.name, ['room'], { room: arRoomNote(view.ar.lengthM) }),
    // In 3D, selecting a spacecraft with a model goes straight to it (step 9.4).
    closeUp: Boolean(model) && app.view === 'scene',
  };
}

// The card's "Sistema solar": nothing selected, both views back to their overview.
app.addEventListener('overview', () => {
  select(null);
  centred = null;
  scene?.home(app.view === 'scene');
  map.goHome();
  showCard();
  writeAddress(time.playback);
});

/**
 * A spacecraft's span with data: as the data was fetched, which is narrower than the
 * catalogue's when Horizons' data now ends sooner, or the catalogue's before it loads.
 */
function coverageOf(id: string, catalogue: { from: string; to: string }) {
  return data?.index.bodies.find((body) => body.id === id)?.coverage ?? catalogue;
}

/** The picker's list, in the language showing now. */
function fillPicker() {
  if (!data) return;
  const all = [...objects.values()];
  const named = (object: SpaceObject) => ({ id: object.id, name: localized(object.name) });
  app.pickerEntries = pickerEntries(
    all.flatMap((o) => {
      if (o.kind !== 'spacecraft') return [];
      const { agency, target, status, launch, positions } = o.mission;
      return [
        {
          ...named(o),
          agency,
          target: localized(target),
          status,
          launch,
          ...('coverage' in positions && { end: coverageOf(o.id, positions.coverage).to }),
        },
      ];
    }),
    [...all.filter((o) => o.kind === 'star'), ...all.filter((o) => o.kind === 'planet')].map(named),
    all.flatMap((o) => (o.kind === 'moon' ? [{ ...named(o), parent: o.around.id }] : [])),
    all.flatMap((o) =>
      o.kind === 'small' ? [{ ...named(o), detail: smallBodyClass(o.class) }] : [],
    ),
  );
}

// Zoom: the tool column's buttons act on whichever view is showing.
app.addEventListener('zoom-by', (event) => {
  const factor = (event as CustomEvent<number>).detail;
  if (app.view === 'map') map.zoomBy(factor);
  else scene?.zoomBy(factor);
});
// The top view: the 3D camera from straight above the focus, or back to three-quarters.
app.addEventListener('look-from-above', (event) => {
  scene?.lookFromAbove((event as CustomEvent<boolean>).detail);
});
// Home: back to the view's overview; in 3D, the camera flies back to the Sun.
app.addEventListener('view-home', () => {
  if (app.view === 'map') {
    map.goHome();
    return;
  }
  scene?.home();
  centred = null;
  showCard();
  writeAddress(time.playback);
});
map.addEventListener('map-view-change', (event) => {
  app.mapAtHome = (event as CustomEvent<boolean>).detail;
});

// The displayed instant: now, or `?t=…` paused there (ADR 0011, docs/guides/time.md).
const time = new TimeController(parseInstant(params.get('t')), showTime);
let addressWrittenAt = 0;

/** Hands the instant to the view showing, and keeps the address bar in step. */
function showTime(playback: Playback) {
  const tdb = tdbSecondsFromUtcMs(playback.instantMs);
  // A hidden map would still redraw on every frame of play: it catches up when it shows.
  if (app.view === 'map') map.time = tdb;
  if (scene) scene.time = tdb;
  app.playback = playback;
  showCard();
  loadYearsFor(playback);
  if (playback.rate !== 0 && !playback.live) {
    if (performance.now() - addressWrittenAt < ADDRESS_EVERY_MS) return;
  }
  writeAddress(playback);
}

/**
 * Writes what's showing into the address bar, so a reload (an update's, ADR 0018) or a
 * shared link comes back to it: `t` (unless following now), `play` while playing at a
 * named speed, `focus`, and `view=2d` if the link asked for the map.
 */
function writeAddress(playback: Playback) {
  addressWrittenAt = performance.now();
  const address = new URL(location.href);
  const set = (name: string, value: string | undefined) =>
    value ? address.searchParams.set(name, value) : address.searchParams.delete(name);
  const speed = playback.live
    ? undefined
    : Object.entries(SPEEDS).find(([, rate]) => rate === Math.abs(playback.rate))?.[0];
  set(
    't',
    playback.live ? undefined : new Date(playback.instantMs).toISOString().slice(0, 16) + 'Z',
  );
  set('play', speed && `${playback.rate < 0 ? '-' : ''}${speed}`);
  set('view', mapAsked ? '2d' : undefined);
  set('focus', centred ?? undefined);
  history.replaceState(null, '', address);
}
showTime(time.playback);

/** Loads the years the shown instant needs (ADR 0011), and redraws once they're in. */
function loadYearsFor(playback: Playback) {
  if (!store) return;
  const loading = store.ensure(yearsToLoad(playback.instantMs, playback.rate));
  map.loadingYears = store.loading;
  loading
    .then((arrived) => {
      if (!arrived) return;
      map.requestUpdate();
      showCard();
      scene?.refresh();
    })
    .catch((error: unknown) => console.error(error))
    .finally(() => (map.loadingYears = store!.loading));
}

// The time bar's intents.
// Play from the button (`null`) starts at the speed suited to what's in view; the speed
// slider's own rates are taken as they come. Neither changes a speed already running.
app.addEventListener('time-play', (event) => {
  time.play((event as CustomEvent<number | null>).detail ?? startRate());
});

/**
 * The speed play starts at (step 10.3): one round of what the camera centres on about its
 * parent in about ten seconds (`suggestedRate`). At the overview, Mercury's round: a week
 * a second.
 */
function startRate(): number {
  const id = centred && centred !== 'sun' ? centred : 'mercury';
  return suggestedRate(periodOf(id, tdbSecondsFromUtcMs(time.playback.instantMs)));
}

/**
 * How long `id` takes to go round its parent at `tdb`, in seconds: a satellite's from its
 * CelesTrak data, a moon's or an orbiter's from its track's mean motion, anything else's
 * from its two-body orbit around the Sun. `null` without data, or on an escape.
 */
function periodOf(id: string, tdb: number): number | null {
  const world = store?.world;
  if (!world) return null;
  const satellite = data?.index.bodies.find((body) => body.id === id)?.satellite;
  if (satellite) return 86_400 / satellite.MEAN_MOTION;
  const track = world.get(id)?.track;
  const sample = track ? trackSampleAt(track.chunks, tdb) : null;
  // Mean motion, in degrees a second.
  if (sample) return 360 / sample[7];
  const [at, velocity] = [positionAt(id, tdb, world), velocityAt(id, tdb, world)];
  return at && velocity ? orbitalPeriod(at, velocity, GM.sun) : null;
}
app.addEventListener('time-pause', () => time.pause());
app.addEventListener('time-seek', (event) => time.seek((event as CustomEvent<number>).detail));
app.addEventListener('time-live', () => time.goLive());

/**
 * Shows the 3D view, or the map where it can't start; the 3D code loads after the page.
 * @param notice What to tell the visitor, if anything (why 3D isn't showing).
 */
async function showView(view: View, notice = '') {
  app.view = view;
  app.trueScale = trueScale[view];
  app.notice = notice;
  showCard();
  map.time = tdbSecondsFromUtcMs(time.playback.instantMs);
  map.hidden = view !== 'map';
  sceneView.hidden = view !== 'scene';
  writeAddress(time.playback);
  if (view === 'map') {
    scene?.stop();
    return;
  }
  const started = await startScene();
  if (!started) {
    // Unless the page is reloading for the missing code (below): it will try again.
    if (!reloading) await showView('map', sceneFailed());
    return;
  }
  started.start();
}

function startScene(): Promise<SolarScene | undefined> {
  sceneStarting ??= (async () => {
    sceneView.textContent = sceneLoading();
    try {
      // three.js is large: it loads only when someone asks for 3D.
      const { SolarScene } = await import('./scene/solar-scene.ts');
      models = await modelsLoading;
      shapes = await shapesLoading;
      const created = await SolarScene.create({
        container: sceneView,
        label: sceneLabel(),
        texturesBase: `${import.meta.env.BASE_URL}textures/`,
        backend: params.get('backend') === 'webgl2' ? 'webgl2' : 'auto',
        sky: '2k_stars_milky_way.jpg',
        onPick: (id) => select(id),
        onAbove: (above) => (app.above = above),
        models: { base: modelsBase, entries: models },
        shapes: { base: shapesBase, entries: shapes },
      });
      sceneView.firstChild?.remove(); // the loading text
      sceneView.style.cssText = 'position:relative;display:grid;min-height:0';
      scene = created;
      created.setPartTexts(partNames());
      fillScene();
      return created;
    } catch (error) {
      console.error(error);
      sceneView.textContent = '';
      return undefined;
    }
  })();
  return sceneStarting;
}

/** Every object's name in the language showing now, by id. */
function names(): Record<string, string> {
  const all: Record<string, string> = {};
  for (const object of objects.values()) all[object.id] = localized(object.name);
  return all;
}

/** Each model's named parts in the language showing now, by spacecraft (step 11.2). */
function partNames(): Record<string, PartText[]> {
  return Object.fromEntries(
    models.map((model) => [model.id, partTexts(model.id, model.labels ?? [])]),
  );
}

/**
 * A tracked body's ellipse at an instant, to draw (from its track); for a moon, also its
 * planet. A small body's centre is the Sun: no parent. A spacecraft that coasts on around
 * the same planet after its data (ADR 0022) keeps its last ellipse from there.
 */
function trackExtras(id: string, center: string, coast?: Coast) {
  const coasting = coast?.center === center ? coastExtras(coast).localOrbit : undefined;
  return {
    parent: center === 'sun' ? undefined : center,
    localOrbit: (t: number) => {
      const chunks = store!.world.get(id)?.track?.chunks;
      const sample = chunks ? trackSampleAt(chunks, t) : null;
      return sample ? sampleOrbit(sample) : (coasting?.(t) ?? null);
    },
  };
}

/**
 * A coasting spacecraft (ADR 0022), for the scene: from when, and around a planet (or
 * Ceres) on an ellipse, that ellipse, to draw instead of a trail. Out in the open, or on a
 * hyperbola (JUICE past Jupiter, without the burn that would capture it), its trail.
 */
function coastExtras(coast: Coast) {
  const [x, y, z, vx, vy, vz] = coast.state;
  const [r, v]: [Vector3, Vector3] = [
    [x, y, z],
    [vx, vy, vz],
  ];
  const mu = GM[coast.center];
  const ellipse =
    coast.center !== 'sun' && orbitalPeriod(r, v, mu) !== null
      ? elementsFromState(r, v, mu, coast.epoch)
      : null;
  return {
    coastsFrom: coast.epoch,
    ...(ellipse && {
      parent: coast.center,
      localOrbit: (t: number) => (t > coast.epoch ? ellipse : null),
    }),
  };
}

/**
 * What kind of guess a spacecraft's position at `tdb` is, if it is one (ADR 0022): a
 * two-body projection past its data, or its flight plan past `planFrom`.
 */
function estimate(id: string, positions: Positions, tdb: number): CardView['estimate'] {
  if (!('coverage' in positions) || !store || !data) return undefined;
  if (coastingAtTime(id, tdb, store.world)) return 'projection';
  return utcMsFromTdbSeconds(tdb) >= Date.parse(`${data.index.planFrom}T00:00Z`)
    ? 'plan'
    : undefined;
}

/**
 * A satellite's ellipse around Earth at an instant (ADR 0016): the two-body orbit its
 * position and velocity there describe, framed with Earth when it's picked.
 */
function satelliteExtras(id: string) {
  return {
    parent: 'earth',
    framedByParent: true,
    localOrbit: (t: number) => {
      const world = store!.world;
      const [at, velocity] = [positionAt(id, t, world), velocityAt(id, t, world)];
      const [earth, earthVelocity] = [positionAt('earth', t, world), velocityAt('earth', t, world)];
      if (!at || !velocity || !earth || !earthVelocity) return null;
      return elementsFromState(subtract(at, earth), subtract(velocity, earthVelocity), EARTH_MU, t);
    },
  };
}

/** Hands the scene its bodies, once both the scene and the data are there. */
function fillScene() {
  if (!scene || !data) return;
  const named = names();
  scene.setBodies(
    data.index.bodies.map((body) => {
      const rings = ringsOf(body.id);
      const ringTexture = RING_TEXTURES[body.id];
      return {
        id: body.id,
        kind: body.kind,
        name: named[body.id]!,
        // Spacecraft are metres across: always drawn at their minimum size.
        radiusKm: radiusKm(body.id),
        chunks: store!.chunks.get(body.id) ?? new Map(),
        texture: TEXTURES[body.id],
        orbit: data!.orbits.planets[body.id],
        rotation: ROTATION[body.id],
        rings: rings && ringTexture ? { ...rings, texture: ringTexture } : undefined,
        // One way to place everything: a track where there is one, else states (ADR 0015).
        place: (t: number) => positionAt(body.id, t, store!.world),
        color: COLORS[body.id],
        ...(body.coast && coastExtras(body.coast)),
        ...(body.track && trackExtras(body.id, body.track.center, body.coast)),
        ...(body.satellite && satelliteExtras(body.id)),
      };
    }),
    {
      name: named.sun!,
      radiusKm: radiusKm('sun'),
      texture: TEXTURES.sun!,
      rotation: ROTATION.sun!,
    },
  );
  // The card may have been closed before 3D first showed: the camera still centres there.
  if (centred && centred !== selected) scene.select(centred, false);
  scene.select(selected, false);
  scene.trueScale = trueScale.scene;
  showTime(time.playback);
}

// Updates while open (ADR 0018, docs/guides/ui-shell.md). A new version's service worker
// waits; it takes over at a safe moment, then the page reloads into it, back where it
// was (the address holds it all) and saying so.
/** sessionStorage: when this tab last reloaded itself (`reloadAllowed`'s cap). */
const RELOADED_KEY = 'apsis.reloaded-at';
/** sessionStorage: set just before an update's reload, so the new page says so. */
const UPDATED_KEY = 'apsis.updated';
/** While an update waits, how often the page asks whether this is a safe moment, in ms. */
const UPDATE_POLL_MS = 5_000;
/**
 * The update, if there is one: `waiting` (downloaded, the old version still runs),
 * `activating` (asked to take over), `ready` (it has: the page runs old code until it
 * reloads; also when another tab let it take over).
 */
let update: 'none' | 'waiting' | 'activating' | 'ready' = 'none';
let updateTimer: ReturnType<typeof setInterval> | undefined;
let registration: ServiceWorkerRegistration | undefined;
/** Fingers and mouse buttons down now, by pointer id: a drag under way. */
const pointersDown = new Set<number>();
let lastInputAt = performance.now();
/** Whether the page came back on screen and nobody has touched it since. */
let returnedUntouched = false;
/** Whether the WebXR tabletop is showing. */
let inAr = false;
/**
 * Whether Quick Look or Scene Viewer has been handed the screen: from the tap until the
 * visitor is back (the page shows again or is touched). Coming back from one doesn't count
 * as a safe moment: idle time counts from there instead.
 */
let arHandedOff = false;
/** Whether the page is reloading itself: what fails meanwhile needn't say so. */
let reloading = false;

const applyUpdate = registerSW({
  onNeedRefresh() {
    update = 'waiting';
    watchUpdate();
  },
  // Given, so that Workbox doesn't reload by itself; the listener below handles it.
  onNeedReload: tookOver,
  onRegisteredSW(_url, registered) {
    registration = registered;
    setInterval(checkForUpdate, UPDATE_CHECK_MS);
  },
});
// The new version has taken over: this page asked it to, or another tab did. Workbox
// misses it on a page that opened before any worker (a first visit), hence our own.
navigator.serviceWorker?.addEventListener('controllerchange', tookOver);

/** The new worker is in charge; the page reloads at a safe moment. */
function tookOver() {
  // A first visit's worker taking charge of the page: nothing new.
  if (update === 'none') return;
  update = 'ready';
  watchUpdate();
}

/** Asks the server whether there's a new version, when it can (on screen and online). */
function checkForUpdate() {
  if (!registration || registration.installing || document.visibilityState !== 'visible') return;
  if (!navigator.onLine) return;
  // A failed check (a flaky connection) is harmless: the next one tries again.
  registration.update().catch(() => undefined);
}

/** Starts looking for a safe moment for the update, and tries now. */
function watchUpdate() {
  updateTimer ??= setInterval(considerUpdate, UPDATE_POLL_MS);
  considerUpdate();
}

/** Applies the update if this is a safe moment (`updateNow`) and the reload cap allows. */
function considerUpdate() {
  if (update === 'none' || update === 'activating') return;
  const ready = updateNow({
    pending: true,
    visible: document.visibilityState === 'visible',
    busy:
      pointersDown.size > 0 ||
      inAr ||
      arHandedOff ||
      (app.view === 'scene' && scene?.flying === true),
    playing: !time.playback.live && time.playback.rate !== 0,
    idleMs: performance.now() - lastInputAt,
    returned: returnedUntouched,
  });
  if (!ready || !reloadAllowed(lastReload(), Date.now())) return;
  if (update === 'ready') {
    reloadPage(true);
  } else {
    // The new worker takes over; `tookOver` follows, still in this safe moment.
    update = 'activating';
    void applyUpdate();
  }
}

/** When this tab last reloaded itself, if it did and storage says so. */
function lastReload(): number | null {
  try {
    return Number(sessionStorage.getItem(RELOADED_KEY)) || null;
  } catch {
    return null;
  }
}

/**
 * Reloads the page where it is: the address first catches up with what's showing.
 * @param updated Whether it's an update's reload: the new page then says so.
 */
function reloadPage(updated: boolean) {
  reloading = true;
  writeAddress(time.playback);
  try {
    sessionStorage.setItem(RELOADED_KEY, String(Date.now()));
    if (updated) sessionStorage.setItem(UPDATED_KEY, '1');
  } catch {
    // Storage blocked: the reload still goes ahead, without the cap or the notice.
  }
  location.reload();
}

/** Whether this page comes from an update's reload (then forgets it: it says so once). */
function justUpdated(): boolean {
  try {
    const updated = sessionStorage.getItem(UPDATED_KEY) !== null;
    sessionStorage.removeItem(UPDATED_KEY);
    return updated;
  } catch {
    return false;
  }
}

function touched() {
  lastInputAt = performance.now();
  returnedUntouched = false;
  arHandedOff = false;
}
const passive = { capture: true, passive: true };
addEventListener(
  'pointerdown',
  (event) => {
    touched();
    pointersDown.add(event.pointerId);
  },
  passive,
);
for (const type of ['pointerup', 'pointercancel'] as const) {
  addEventListener(type, (event) => pointersDown.delete(event.pointerId), passive);
}
for (const type of ['pointermove', 'wheel', 'keydown'] as const) {
  addEventListener(type, touched, passive);
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') {
    pointersDown.clear();
    return;
  }
  // Back on screen: the safest moment, unless it's back from an AR viewer.
  returnedUntouched = !arHandedOff;
  arHandedOff = false;
  lastInputAt = performance.now();
  checkForUpdate();
  considerUpdate();
});

// The safety net: a lazy file (the 3D view's code) that's gone from the server means the
// page runs an old version; one reload brings the new one. The cap stops a loop: a second
// failure soon after fails as before (the map, and why).
addEventListener('vite:preloadError', (event) => {
  if (!reloadAllowed(lastReload(), Date.now())) return;
  event.preventDefault();
  reloadPage(false);
});

await showLocale(pickLocale(localStorage.getItem(LOCALE_KEY), navigator.languages));
document.body.replaceChildren(app);
void showView(mapAsked ? 'map' : 'scene');
if (justUpdated()) say(appUpdated(__APP_VERSION__));

try {
  const base = `${import.meta.env.BASE_URL}data/`;
  data = await loadCatalogue(base);
  relink();
  store = new ChunkStore(base, data.index);
  // The map leaves moons and satellites out: at its scale they sit on their planet.
  const onMap = data.index.bodies.filter((body) => body.kind !== 'moon' && !body.satellite);
  const bodies: MapBody[] = onMap.map((body) => ({
    id: body.id,
    kind: body.kind,
    chunks: store!.chunks.get(body.id) ?? new Map(),
    years: body.years.map((entry) => entry.year),
    orbit: data!.orbits.planets[body.id],
    ...(body.kind === 'small' && {
      place: (t: number) => positionAt(body.id, t, store!.world),
      orbitAt: trackExtras(body.id, 'sun').localOrbit,
    }),
  }));
  map.bodies = bodies;
  map.names = names();
  fillPicker();
  if (selected) select(selected, 'jump');
  await store.ensure(yearsToLoad(time.playback.instantMs, time.playback.rate));
  map.status = 'ready';
  showCard();
  app.fetchedAt = data.index.fetchedAt;
  // Playback runs from the first archived year to the end of the live data. The live
  // span's dates are TDB; ending two minutes early keeps clear of the last sample
  // whatever the 69 s offset to UTC.
  const firstYear = Math.min(...data.index.bodies.flatMap((body) => body.years.map((y) => y.year)));
  time.range = app.timeRange = {
    startMs: Date.UTC(firstYear, 0, 1),
    endMs: Date.parse(`${data.index.span.stop}T00:00Z`) - 120_000,
  };
  // `?play=day` (or another named speed; `-day` backwards) starts playing from the link.
  const play = params.get('play');
  const speed = play?.replace(/^-/, '') as Speed | undefined;
  if (speed && speed in SPEEDS) time.play((play!.startsWith('-') ? -1 : 1) * SPEEDS[speed]);
  fillScene();
} catch (error) {
  console.error(error);
  map.status = 'failed';
  if (app.view === 'scene') app.notice = dataFailed();
}
