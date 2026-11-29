/**
 * Wires the app together: picks the language, shows the shell and the map, loads the
 * data, keeps the displayed instant moving, and starts the 3D view the first time it's
 * asked for. Storage, the clock, the address bar and the browser's language
 * preferences are touched only here (the edges, ADR 0001).
 *
 * Address parameters, for links and tests: `t=2026-12-03T16:15Z` (show that instant,
 * paused), `play=day|week|month` (play at that speed, `-day` backwards), `view=3d`
 * (start in 3D), `focus=juno` (what the 3D camera centres on, and what's selected when
 * the page opens; ADR 0019), `backend=webgl2` (force the 3D fallback). The address follows the first four as
 * they change, so a reload comes back to the same place (an update's, ADR 0018).
 */
import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import './ui/styles.css';
import { localized, pickLocale, setLocale, type Locale } from './i18n/localization.ts';
import { RADIUS_KM } from './core/bodies.ts';
import { findObject, linkCatalogue, type Objects } from './core/objects.ts';
import { ROTATION } from './core/rotation.ts';
import { bodyName } from './i18n/bodies.ts';
import { SPEEDS, type Playback, type Speed } from './core/playback.ts';
import { parseInstant, tdbSecondsFromUtcMs } from './core/time.ts';
import { TimeController } from './time/controller.ts';
import {
  ChunkStore,
  loadCatalogue,
  loadGallery,
  loadModels,
  loadShapes,
  type Catalogue,
} from './data/load.ts';
import { instantWithData, looseDateStart } from './core/catalogue.ts';
import { cardView, type Unmodelled } from './core/card.ts';
import { earthOrbitFacts, factsAt } from './core/facts.ts';
import {
  positionAt,
  SATELLITE_DAYS,
  trackOffset,
  trackSampleAt,
  velocityAt,
} from './core/positions.ts';
import { elementsFromState, sampleOrbit } from './core/elements.ts';
import { EARTH_MU, gpEpochMs } from './core/earth-orbit.ts';
import { subtract } from './core/math.ts';
import { arFile, quickLookHref, sceneViewerUrl, type ArSize } from './core/ar.ts';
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
  arSizeNotes,
  closeLabel,
  scaleNote,
  sceneFailed,
  sceneLabel,
  sceneLoading,
} from './ui/messages.ts';
import { openInQuickLook } from './scene/quick-look.ts';
import type { ModelEntry } from './core/models.ts';
import { trailPoints } from './core/trails.ts';
import type { TableBody } from './scene/tabletop.ts';
import type { View } from './ui/view-switch.ts';
import './map/solar-map.ts';
import './ui/apsis-app.ts';

const LOCALE_KEY = 'apsis.locale';
/** How long a passing notice (the scale just chosen) stays, in ms. */
const NOTICE_MS = 3_000;
/** How often, at most, the address bar follows the playing instant, in ms. */
const ADDRESS_EVERY_MS = 500;
/** Texture files (public/textures, credited in CREDITS.md), by body id. */
const TEXTURES: Readonly<Record<string, string>> = {
  sun: '2k_sun.jpg',
  mercury: '2k_mercury.jpg',
  venus: '2k_venus_atmosphere.jpg',
  earth: '2k_earth_daymap.jpg',
  mars: '2k_mars.jpg',
  jupiter: '2k_jupiter.jpg',
  saturn: '2k_saturn.jpg',
  uranus: '2k_uranus.jpg',
  neptune: '2k_neptune.jpg',
  // Moons: loaded only when a close-up shows them (never precached).
  moon: 'bodies/2k_moon.jpg',
  io: 'bodies/2k_io.jpg',
  europa: 'bodies/2k_europa.jpg',
  ganymede: 'bodies/2k_ganymede.jpg',
  callisto: 'bodies/2k_callisto.jpg',
  enceladus: 'bodies/2k_enceladus.jpg',
  titan: 'bodies/2k_titan.jpg',
  phobos: 'bodies/2k_phobos.jpg',
  deimos: 'bodies/2k_deimos.jpg',
  triton: 'bodies/2k_triton.jpg',
  charon: 'bodies/2k_charon.jpg',
  mimas: 'bodies/2k_mimas.jpg',
  tethys: 'bodies/2k_tethys.jpg',
  dione: 'bodies/2k_dione.jpg',
  rhea: 'bodies/2k_rhea.jpg',
  iapetus: 'bodies/2k_iapetus.jpg',
  miranda: 'bodies/2k_miranda.jpg',
  ariel: 'bodies/2k_ariel.jpg',
  umbriel: 'bodies/2k_umbriel.jpg',
  titania: 'bodies/2k_titania.jpg',
  oberon: 'bodies/2k_oberon.jpg',
  pluto: 'bodies/2k_pluto.jpg',
  ceres: 'bodies/2k_ceres.jpg',
  vesta: 'bodies/2k_vesta.jpg',
  bennu: 'bodies/2k_bennu.jpg',
};
/** Rings' textures (with transparency), by planet id. */
const RING_TEXTURES: Readonly<Record<string, string>> = { saturn: '2k_saturn_ring_alpha.png' };
/** Moons and small bodies without a map: a rock colour each. */
const COLORS: Readonly<Record<string, string>> = {
  hyperion: '#a39684',
  phoebe: '#3f3c39',
  amalthea: '#8c5a46',
  proteus: '#4b4946',
  nix: '#bdbab4',
  hydra: '#c6c3be',
  'psyche-asteroid': '#8d877d',
  didymos: '#77716b',
  // Ryugu is among the darkest asteroids known; Apophis is a paler stony one.
  ryugu: '#4b4743',
  apophis: '#8a8177',
  'comet-67p': '#56524d',
  arrokoth: '#a0675c',
};

const params = new URLSearchParams(location.search);
const app = document.createElement('apsis-app');
app.version = __APP_VERSION__;
const map = document.createElement('solar-map');
const sceneView = document.createElement('div');
sceneView.style.cssText =
  'position:relative;display:grid;place-content:center;min-height:0;color:var(--color-muted)';
sceneView.hidden = true;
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
    ...(gallery && { gallery }),
  });
}

/** A body's mean radius, km: the Sun's and the planets' from the objects. Spacecraft: 0. */
function radiusKm(id: string): number {
  const object = findObject(objects, id);
  if (object) return object.kind === 'spacecraft' ? 0 : object.size.radiusKm;
  return RADIUS_KM[id] ?? 0;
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
/** Whether the 3D camera is close up to the selected spacecraft's model. */
let closeUp = false;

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
 * On an iPhone, the selected spacecraft's 1 m USDZ, fetched as soon as its card shows so
 * "En tu casa (RA)" opens at once (ADR 0014): whose it is, and the file as a blob URL
 * once it has arrived. One spacecraft at a time. The service worker keeps the last few
 * for offline. (On Android, Scene Viewer fetches files itself: nothing to get ready.)
 */
let arReady: { id: string; href?: string } | undefined;

/** Starts fetching a spacecraft's 1 m USDZ, unless it's already the one getting ready. */
function prepareAr(model: ModelEntry) {
  if (arViewer !== 'quick-look' || arReady?.id === model.id) return;
  if (arReady?.href) URL.revokeObjectURL(arReady.href);
  const ready: { id: string; href?: string } = { id: model.id };
  arReady = ready;
  // A failure (offline, and not kept) leaves it unready: a tap says so, or downloads it.
  void fetch(arUrl(arFile(model.id, 'room', 'usdz')))
    .then((response) => (response.ok ? response.blob() : null))
    .then((blob) => {
      if (!blob || arReady !== ready) return;
      ready.href = URL.createObjectURL(new Blob([blob], { type: 'model/vnd.usdz+zip' }));
    })
    .catch(() => undefined);
}

/** Scene Viewer's links for a spacecraft's two AR sizes, titled with its name and size. */
function sceneViewerHrefs(model: ModelEntry, name: string): Record<ArSize, string> {
  const notes = arSizeNotes(model);
  const href = (size: ArSize) =>
    sceneViewerUrl(
      arUrl(arFile(model.id, size, 'glb')),
      `${name} · ${notes[size]}`,
      location.href,
      size,
    );
  return { room: href('room'), real: href('real') };
}

/** A spacecraft's AR file, as an absolute URL (AR viewers fetch it themselves). */
function arUrl(file: string): string {
  return new URL(`ar/${file}`, new URL(modelsBase, location.href)).href;
}

// The card's "En tu casa" on an iPhone: the AR copy, converted to USDZ, in Quick Look.
// (On Android, the card's link has already opened Scene Viewer.)
app.addEventListener('ar-view', (event) => {
  const model = models.find((entry) => entry.id === selected);
  if (!model) return;
  const size = (event as CustomEvent<ArSize>).detail;
  if (arViewer !== 'quick-look') {
    arHandedOff = true;
    return;
  }
  // Straight from the tap, nothing awaited, so Safari still counts it as the visitor's:
  // the 1 m file if it has arrived, else the file's address for Quick Look to download.
  if (size === 'room' && arReady?.id === model.id && arReady.href) {
    arHandedOff = true;
    openInQuickLook(arReady.href);
  } else if (!navigator.onLine) {
    say(arOffline());
  } else {
    arHandedOff = true;
    openInQuickLook(quickLookHref(arUrl(arFile(model.id, size, 'usdz')), size));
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
    map.names = names();
    fillPicker();
    showCard();
  });
});

app.addEventListener('view-change', (event) => {
  void showView((event as CustomEvent<View>).detail);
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
  const mission = id ? data?.missions.find((entry) => entry.id === id) : undefined;
  const satellite = id ? data?.index.bodies.find((body) => body.id === id)?.satellite : undefined;
  if (satellite) {
    // Its orbital data holds for a few days (ADR 0016): far from them, back to its date.
    const epochMs = gpEpochMs(satellite);
    if (Math.abs(time.playback.instantMs - epochMs) > SATELLITE_DAYS * 86_400_000) {
      time.seek(epochMs);
    }
  } else if (mission) {
    const instant = instantWithData(mission, time.playback.instantMs);
    if (instant !== time.playback.instantMs) time.seek(instant);
  }
  selected = id;
  if (id) centred = id;
  closeUp = false;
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
  if (!selected || !data || !store) {
    app.card = app.objectCard = undefined;
    return;
  }
  galleryLoading ??= loadGallery(`${import.meta.env.BASE_URL}gallery/`).then((loaded) => {
    gallery = loaded;
    relink();
    showCard();
  });
  const tdb = tdbSecondsFromUtcMs(time.playback.instantMs);
  const object = findObject(objects, selected);
  if (object) {
    const [at, velocity] = [
      positionAt(selected, tdb, store.world),
      velocityAt(selected, tdb, store.world),
    ];
    app.card = undefined;
    app.objectCard = cardView(object, time.playback.instantMs, {
      lang: app.locale === 'en' ? 'en' : 'es',
      position:
        at && velocity ? factsAt(at, velocity, positionAt('earth', tdb, store.world)) : null,
      unmodelled: unmodelled(),
    });
    return;
  }
  app.objectCard = undefined;
  const entry = data.index.bodies.find((b) => b.id === selected);
  const kind = selected === 'sun' ? 'sun' : entry?.kind;
  if (!kind) return;
  const world = store.world;
  const at = positionAt(selected, tdb, world);
  const velocity = velocityAt(selected, tdb, world);
  // Computed from orbital elements when its track covers this instant (ADR 0015).
  const track = world.get(selected)?.track;
  const computed = track !== undefined && trackOffset(track.chunks, tdb) !== null;
  const name = names()[selected] ?? selected;
  const model = models.find((entry) => entry.id === selected);
  if (model) prepareAr(model);
  const mission = data.missions.find((m) => m.id === selected);
  const earth = positionAt('earth', tdb, world);
  const earthVelocity = velocityAt('earth', tdb, world);
  app.card = {
    id: selected,
    kind,
    name,
    mission,
    gallery: gallery?.get(selected),
    facts: at && velocity ? factsAt(at, velocity, earth) : null,
    aroundEarth: entry?.satellite && {
      facts:
        at && velocity && earth && earthVelocity
          ? earthOrbitFacts(at, velocity, earth, earthVelocity)
          : null,
      periodSeconds: 86_400 / entry.satellite.MEAN_MOTION,
      epochMs: gpEpochMs(entry.satellite),
    },
    parent: entry?.track && kind === 'moon' ? names()[entry.track.center] : undefined,
    up: upFrom(kind, entry, computed),
    computed,
    instantMs: time.playback.instantMs,
    model,
    shape: shapes.find((entry) => entry.id === selected),
    closeUp,
    ar: !model
      ? undefined
      : arViewer === 'scene-viewer'
        ? { viewer: 'scene-viewer', href: sceneViewerHrefs(model, name) }
        : arViewer === 'quick-look'
          ? { viewer: 'quick-look' }
          : undefined,
  };
}

/**
 * What circles the objects but isn't on the model yet (step 9.5), for their cards: moons
 * and small bodies always, satellites around Earth, orbiters while they're there.
 */
function unmodelled(): Unmodelled[] {
  if (!data) return [];
  const named = names();
  const bodies = data.index.bodies.flatMap((body): Unmodelled[] =>
    (body.kind === 'moon' || body.kind === 'small') && body.track
      ? [
          {
            id: body.id,
            name: named[body.id] ?? body.id,
            kind: body.kind,
            around: body.track.center,
          },
        ]
      : [],
  );
  const craft = data.missions.flatMap((mission): Unmodelled[] => {
    const base = { id: mission.id, name: mission.name, kind: 'spacecraft' as const };
    if (mission.celestrak !== undefined) return [{ ...base, around: 'earth' }];
    if (!mission.orbiting) return [];
    const { body, from, to } = mission.orbiting;
    return [
      {
        ...base,
        around: body,
        fromMs: looseDateStart(from),
        ...(to !== undefined && { toMs: looseDateStart(to) }),
      },
    ];
  });
  return [...bodies, ...craft];
}

/**
 * One level up from the selection (ADR 0019): a satellite's Earth, a moon's planet, an
 * orbiter's while its track covers the instant; the solar system for the rest; none for
 * the Sun.
 */
function upFrom(
  kind: string,
  entry: Catalogue['index']['bodies'][number] | undefined,
  computed: boolean,
): { id: string; name: string } | 'solar-system' | undefined {
  if (kind === 'sun') return undefined;
  const parent = entry?.satellite
    ? 'earth'
    : entry?.track && entry.track.center !== 'sun' && (kind === 'moon' || computed)
      ? entry.track.center
      : undefined;
  return parent ? { id: parent, name: names()[parent] ?? parent } : 'solar-system';
}

// The card's "Sistema solar": nothing selected, both views back to their overview.
app.addEventListener('overview', () => {
  select(null);
  centred = null;
  closeUp = false;
  scene?.home(app.view === 'scene');
  map.goHome();
  showCard();
  writeAddress(time.playback);
});

// The card's close-up: dive to the model in 3D (from the map, 3D opens first), or back out.
app.addEventListener('close-up', (event) => {
  const on = (event as CustomEvent<boolean>).detail;
  void (async () => {
    if (on && app.view !== 'scene') await showView('scene');
    closeUp = on;
    scene?.closeUp(on);
    showCard();
  })();
});

/** The picker's list, in the language showing now. */
function fillPicker() {
  if (!data) return;
  const planets = data.index.bodies.filter((body) => body.kind === 'planet');
  const moons = data.index.bodies.flatMap((body) =>
    body.kind === 'moon' && body.track ? [{ id: body.id, parent: body.track.center }] : [],
  );
  const small = data.index.bodies.filter((body) => body.kind === 'small').map((body) => body.id);
  const named = names();
  app.pickerEntries = pickerEntries(
    data.missions,
    ['sun', ...planets.map((body) => body.id)].map((id) => ({ id, name: named[id] ?? id })),
    moons,
    small,
  );
}

// Zoom: the tool column's buttons act on whichever view is showing.
app.addEventListener('zoom-by', (event) => {
  const factor = (event as CustomEvent<number>).detail;
  if (app.view === 'map') map.zoomBy(factor);
  else scene?.zoomBy(factor);
});
// Home: back to the view's overview; in 3D, the camera flies back to the Sun.
app.addEventListener('view-home', () => {
  if (app.view === 'map') {
    map.goHome();
    return;
  }
  scene?.home();
  centred = null;
  closeUp = false;
  showCard();
  writeAddress(time.playback);
});
map.addEventListener('map-view-change', (event) => {
  app.mapAtHome = (event as CustomEvent<boolean>).detail;
});

// The displayed instant: now, or `?t=…` paused there (ADR 0011, docs/guides/time.md).
const time = new TimeController(parseInstant(params.get('t')), showTime);
let addressWrittenAt = 0;

/** Hands the instant to both views, and keeps the address bar in step. */
function showTime(playback: Playback) {
  const tdb = tdbSecondsFromUtcMs(playback.instantMs);
  map.time = tdb;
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
 * named speed, `view=3d` and `focus`.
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
  set('view', app.view === 'scene' ? '3d' : undefined);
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
app.addEventListener('time-play', (event) => time.play((event as CustomEvent<number>).detail));
app.addEventListener('time-pause', () => time.pause());
app.addEventListener('time-seek', (event) => time.seek((event as CustomEvent<number>).detail));
app.addEventListener('time-live', () => time.goLive());

/**
 * Shows the map or the 3D view; the 3D code loads the first time it's needed.
 * @param notice What to tell the visitor, if anything (why 3D isn't showing).
 */
async function showView(view: View, notice = '') {
  app.view = view;
  app.trueScale = trueScale[view];
  app.notice = notice;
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
        models: { base: modelsBase, entries: models },
        shapes: { base: shapesBase, entries: shapes },
      });
      sceneView.firstChild?.remove(); // the loading text
      sceneView.style.cssText = 'position:relative;display:grid;min-height:0';
      scene = created;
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

/**
 * Every body's name in the language showing now: the objects' (the Sun, the planets),
 * moons and small bodies translated, missions as named.
 */
function names(): Record<string, string> {
  const all: Record<string, string> = {};
  for (const object of objects.values()) all[object.id] = localized(object.name);
  for (const body of data?.index.bodies ?? []) {
    all[body.id] ??=
      body.kind === 'moon' || body.kind === 'small'
        ? bodyName(body.id)
        : (data!.missions.find((mission) => mission.id === body.id)?.name ?? body.id);
  }
  return all;
}

/**
 * A tracked body's ellipse at an instant, to draw (from its track); for a moon, also its
 * planet. A small body's centre is the Sun: no parent.
 */
function trackExtras(id: string, center: string) {
  return {
    parent: center === 'sun' ? undefined : center,
    localOrbit: (t: number) => {
      const chunks = store!.world.get(id)?.track?.chunks;
      const sample = chunks ? trackSampleAt(chunks, t) : null;
      return sample ? sampleOrbit(sample) : null;
    },
  };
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
        ...(body.track && trackExtras(body.id, body.track.center)),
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
  // A close-up asked for before the data arrived (from the map, right at start-up) stays:
  // selecting the focus again would back out of it.
  if (closeUp) scene.closeUp(true);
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
      closeUp ||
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
if (params.get('view') === '3d') void showView('scene');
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
  // `?play=day` (or week, month; `-day` backwards) starts playing from the link.
  const play = params.get('play');
  const speed = play?.replace(/^-/, '') as Speed | undefined;
  if (speed && speed in SPEEDS) time.play((play!.startsWith('-') ? -1 : 1) * SPEEDS[speed]);
  fillScene();
} catch (error) {
  console.error(error);
  map.status = 'failed';
}
