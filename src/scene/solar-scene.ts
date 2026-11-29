/**
 * The 3D view (ADR 0001, 0004, 0005): the Sun and the planets at true size with a
 * minimum size on screen and their orbits, the spacecraft with their trails, and every
 * body's name (`LabelLayer`), around whatever the camera looks at.
 * See docs/guides/scene.md.
 *
 * Positions stay in km as 64-bit numbers. Every frame, the focus's position is
 * subtracted before anything reaches three.js (the floating origin), so the GPU's
 * 32-bit floats only see small numbers near what you're looking at. Then the whole
 * world is turned with the focus and its parent (ADR 0019), so the camera, which only
 * ever orbits the origin, goes round with them.
 */
import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { defaultAttitude } from '../core/attitude.ts';
import { position, type BodyKind, type Chunk } from '../core/ephemeris.ts';
import type { ModelEntry } from '../core/models.ts';
import type { ShapeEntry } from '../core/shapes.ts';
import { galacticAxes, pairFrame, pairInView, toScene, type Axes } from '../core/frames.ts';
import { stateFromChunks } from '../core/interpolate.ts';
import {
  add,
  cross,
  dot,
  length,
  normalize,
  radians,
  scale,
  subtract,
  type Vector3,
} from '../core/math.ts';
import type { Box } from '../core/labels.ts';
import { pickAt } from '../core/pick.ts';
import { orbitPathThrough, type OrbitalElements } from '../core/orbits.ts';
import { bodyAxes, type RotationModel } from '../core/rotation.ts';
import { TRAIL_DAYS, trailPoints } from '../core/trails.ts';
import { KM_PER_AU } from '../core/units.ts';
import {
  apparentPx,
  CRAFT_MIN_DIAMETER_PX,
  displayRadius,
  MOON_MIN_DIAMETER_PX,
  SMALL_MIN_DIAMETER_PX,
  modelShows,
  moonCrowds,
  nearPlaneKm,
  MIN_DIAMETER_PX,
  SUN_MIN_DIAMETER_PX,
  unitsPerPixel,
} from './apparent-size.ts';
import { BodyShapes } from './body-shapes.ts';
import { CraftModels } from './craft-models.ts';
import { LabelLayer, type PartText, type ScreenBody, type ScreenPart } from './label-layer.ts';
import { flightOrigin } from './flight.ts';
import { heldFocus, type Sighting } from './held-focus.ts';
import { sphereBasis } from './sphere-basis.ts';

/** A body the scene can draw. */
export type SceneBody = {
  id: string;
  kind: BodyKind;
  /** Shown on the body's label, in the visitor's language. */
  name: string;
  radiusKm: number;
  chunks: ReadonlyMap<number, Chunk>;
  /** File name in the textures folder, for bodies drawn as spheres. */
  texture?: string | undefined;
  orbit?: OrbitalElements | undefined;
  /** How it's tilted and spins; without one it isn't turned. */
  rotation?: RotationModel | undefined;
  /** Rings in its equatorial plane, in km from its centre (Saturn). */
  rings?: { innerKm: number; outerKm: number; texture: string } | undefined;
  /**
   * Where it is at an instant, heliocentric km (`positionAt`, ADR 0015); without it,
   * from `chunks`.
   */
  place?: ((t: number) => Vector3 | null) | undefined;
  /**
   * The planet it circles: a moon (which faces it, and hides when too close to it on
   * screen) or an orbiter while it is there (ADR 0015).
   */
  parent?: string | undefined;
  /**
   * Its ellipse at an instant, to draw: around its `parent` for a moon, around the Sun
   * for a small body (from its track, ADR 0015).
   */
  localOrbit?: ((t: number) => OrbitalElements | null) | undefined;
  /**
   * Framed with its `parent` when it becomes the focus, instead of its neighbourhood in
   * the solar system: a satellite, whose orbit is too small to see from there (ADR 0016).
   */
  framedByParent?: boolean | undefined;
  /** A colour for a body without a texture map (a comet, a small asteroid). */
  color?: string | undefined;
  /**
   * From this instant (TDB seconds) on, a spacecraft's positions are a two-body projection
   * from its last data (ADR 0022): its trail comes from `place`, and it and its orbit are
   * dashed.
   */
  coastsFrom?: number | undefined;
};

/**
 * A pair the camera turns with (ADR 0019): which (`'io>jupiter'`, or `'stars'`), and the
 * turn that takes the world into its frame at the shown instant.
 */
type Pair = { key: string; turn: THREE.Quaternion };

/** Which GPU interface draws the scene. */
export type Backend = 'webgpu' | 'webgl2';

/** What the scene needs from its host. */
export type SceneOptions = {
  /** The element the canvas fills. */
  container: HTMLElement;
  /** What the canvas shows, for screen readers. */
  label: string;
  /** Where `SceneBody.texture` files live (a URL ending in `/`). */
  texturesBase: string;
  /** `webgl2` forces the fallback, as browser tests do; otherwise three.js picks. */
  backend?: 'auto' | 'webgl2';
  /** The background's texture file: the Milky Way, in galactic coordinates. */
  sky?: string;
  /** Called with a body's id when it's tapped or clicked. */
  onPick?: (id: string) => void;
  /** Called when the camera comes to look from above, or leaves it (`lookFromAbove`). */
  onAbove?: (above: boolean) => void;
  /** The spacecraft models: their folder (a URL ending in `/`) and what's there. */
  models?: { base: string; entries: readonly ModelEntry[] };
  /** The irregular bodies' real shapes: their folder and what's there. */
  shapes?: { base: string; entries: readonly ShapeEntry[] };
};

/** Vertical field of view, in degrees. */
const FOV_DEG = 45;
/** Camera clipping: from 1 km to 1,000 AU. The logarithmic depth buffer copes. */
const NEAR_KM = 1;
const FAR_KM = 1_000 * KM_PER_AU;
/** Where the camera starts: this far from the Sun, this high above the ecliptic. */
const START_DISTANCE_KM = 3.2 * KM_PER_AU;
const START_ELEVATION_DEG = 32;
/** Which way the camera looks at the Sun from at first, and from home: from above the ecliptic. */
const START_DIRECTION = new THREE.Vector3(
  0,
  Math.sin(radians(START_ELEVATION_DEG)),
  Math.cos(radians(START_ELEVATION_DEG)),
);
/**
 * The top view (`lookFromAbove`): the camera this far off straight above the focus, so the
 * view keeps its bearing (exactly overhead, "up" on screen would be undefined), and counted
 * as from above within this many degrees of overhead.
 */
const ABOVE_TILT_DEG = 0.5;
const ABOVE_WITHIN_DEG = 3;
/**
 * From above the Sun, the camera rises at least far enough to show this radius across the
 * screen's narrow side: Mars's orbit, the inner planets laid out like a map.
 */
const ABOVE_SUN_RADIUS_KM = 1.75 * KM_PER_AU;
/** How far the camera can pull back. */
const MAX_DISTANCE_KM = 400 * KM_PER_AU;
/** On a new focus, the camera frames it from this many radii away. */
const FOCUS_DISTANCE_RADII = 12;
/**
 * A spacecraft has no size to frame: the camera stands back this many times its
 * distance from the Sun, outside it and looking in, so its neighbourhood shows (ADR
 * 0005): the inner planets for Psyche, the outer system for Voyager. At least the minimum.
 */
const CRAFT_FOCUS_SUN_DISTANCES = 1.5;
/** A satellite framed with its planet: from this many of the planet's radii away. */
const PARENT_FRAMING_RADII = 5;
const CRAFT_FOCUS_MIN_KM = 0.05 * KM_PER_AU;
/** How close the camera may come to a spacecraft without a model: just a marker. */
const CRAFT_MIN_DISTANCE_KM = 1_000;
/** With a model, as close as this many times its length, from its centre. */
const MODEL_MIN_DISTANCE_LENGTHS = 0.8;
/**
 * How long a flight takes, from its shortest to its longest; none with reduced motion.
 * In between it grows with the orders of magnitude it crosses: a hop between planets is
 * quick, a dive from the solar system to a spacecraft's antenna takes its time.
 */
const FLIGHT_MS = { min: 900, perDecade: 220, max: 3_200 };
/** A close-up frames a spacecraft from this many times its length. */
const CLOSE_UP_LENGTHS = 2.2;
/**
 * A close-up looks at the spacecraft's sunlit side, this far round from the Sun's
 * direction (0° would be the Sun behind the camera, flat light) and this high above
 * the ecliptic.
 */
const CLOSE_UP_PHASE_DEG = 55;
const CLOSE_UP_ELEVATION_DEG = 18;
/**
 * The focus's motion relative to its parent, for its frame (ADR 0019), comes from its
 * positions this many seconds apart: a few degrees of the ISS's 92-minute orbit.
 */
const PAIR_STEP_S = 60;
/** A press that moves less than this, in px, is a tap, not a turn of the camera. */
const TAP_SLOP_PX = 8;
/** Points per orbit line. */
const ORBIT_POINTS = 360;
/** A projected path's dashes and gaps, in px on screen (ADR 0022). */
const DASH_PX = 7;
/** A little light on the night sides, so planets don't vanish against space. */
const AMBIENT_INTENSITY = 0.06;
const SUN_INTENSITY = 2.5;
/** The sky's distance from the camera: beyond everything drawn, inside the far plane. */
const SKY_DISTANCE_KM = 500 * KM_PER_AU;
/** How bright the sky is drawn, 0 to 1: dim, so names and orbits stay readable. */
const SKY_BRIGHTNESS = 0.35;

/**
 * A body on screen: its sphere, and its orbit (planets) or trail (spacecraft); for a
 * spacecraft close enough, its model instead of the sphere.
 */
type Drawn = {
  body: SceneBody;
  mesh: THREE.Mesh;
  orbit?: THREE.Line;
  trail?: THREE.Line;
  modelShown?: boolean;
  /** Whether its sphere has given way to its real shape (`#showShape`). */
  shaped?: boolean;
};

/** Each kind's smallest size on screen. */
const MINIMUM_PX: Record<BodyKind | 'sun', number> = {
  sun: SUN_MIN_DIAMETER_PX,
  planet: MIN_DIAMETER_PX,
  spacecraft: CRAFT_MIN_DIAMETER_PX,
  moon: MOON_MIN_DIAMETER_PX,
  small: SMALL_MIN_DIAMETER_PX,
};
/**
 * A moon shows once it's this many px clear of its planet's disc on screen; closer, it
 * and its orbit would only crowd the planet.
 */
const MOON_CLEARANCE_PX = 8;
/** An irregular body's real shape loads, and replaces its sphere, from this size on screen. */
const SHAPE_MIN_PX = 16;
/**
 * A close-up names the spacecraft's parts (step 11.2) while its model spans at least this
 * share of the view's narrow side: zoomed out further, the labels would crowd a speck.
 */
const PARTS_MIN_SHARE = 0.25;
/**
 * A part's label hides when the model stands between it and the camera: when a ray to its
 * pin meets the model more than this share of the model's length short of the pin. The
 * pin's own part, up to that thick (a 4.4 m module on the 109 m ISS), doesn't hide it.
 */
const PART_HIDDEN_MARGIN = 0.04;
/** A part is checked again once the camera has moved this share of the model's length. */
const PART_RECHECK = 0.005;
/**
 * The tool column (ui/apsis-app.ts), which on a phone floats over the view's right edge:
 * its margins beside its width (`--tools-width`), and its height below `--tools-top`, in px.
 * Part labels keep clear of it.
 */
const TOOLS_MARGIN_PX = 20;
const TOOLS_HEIGHT_PX = 150;

/** The 3D view. Create it with `SolarScene.create`, which resolves once it can draw. */
export class SolarScene {
  #renderer: THREE.WebGPURenderer;
  #scene = new THREE.Scene();
  /**
   * Everything that's in space, turned with the focus and its parent (ADR 0019): the
   * camera and its controls live outside it, in the turning frame.
   */
  #world = new THREE.Group();
  /** The camera's position in the world's own axes, this frame: for distances. */
  #eye = new THREE.Vector3();
  /** The pair the world turned with last frame (`Pair.key`). */
  #pairKey: string | undefined;
  /**
   * How the camera stands in the pair's frame: the world's turn is this, then the turn into
   * the frame. None after a flight (the frame as it is); taken over unchanged when the pair
   * changes under the camera, so the view doesn't jump (ADR 0019).
   */
  #standing = new THREE.Quaternion();
  #camera = new THREE.PerspectiveCamera(FOV_DEG, 1, NEAR_KM, FAR_KM);
  #controls: OrbitControls;
  #sunLight = new THREE.PointLight(0xffffff, SUN_INTENSITY, 0, 0);
  #sphere = new THREE.SphereGeometry(1, 64, 32);
  #textures = new THREE.TextureLoader();
  #drawn: Drawn[] = [];
  #sun: Drawn;
  #options: SceneOptions;
  #observer: ResizeObserver;
  #width = 1;
  #height = 1;
  #labels: LabelLayer;
  #sky?: THREE.Mesh;
  #time = 0;
  #focus = 'sun';
  /** The selected body, whose label stands out; `null` when nothing is. */
  #selected: string | null = null;
  /** The origin used last frame: the focus's position, or a point on the way to it. */
  #origin: Vector3 = [0, 0, 0];
  /** Where the focus was last seen, for instants it has no position (`#focusAt`). */
  #lastSeen: Sighting | undefined;
  /** Whether the focus has no position this frame, and the view holds. */
  #held = false;
  /**
   * A flight under way: where it started and when; where it ends and how long it takes
   * are worked out on its first frame, once the target's position is known.
   */
  #flight:
    | {
        from: Vector3;
        /** How the world was turned when it started. */
        turn: THREE.Quaternion;
        direction: THREE.Vector3;
        distance: number;
        at: number;
        still: boolean;
        /** Back to the overview: to where the camera started, not just to the Sun. */
        home?: boolean;
        /** Only a new angle on the same focus: where the camera goes (`lookFromAbove`). */
        aim?: { direction: THREE.Vector3; distance: number };
        to?: { direction: THREE.Vector3; distance: number; ms: number };
      }
    | undefined;
  /** Where each body was on screen last frame, for taps. */
  #onScreen: ScreenBody[] = [];
  #press: { id: number; x: number; y: number } | undefined;
  #models: CraftModels | undefined;
  #shapes: BodyShapes | undefined;
  #trueScale = false;
  #orbitColor: THREE.Color;
  #craftColor: THREE.Color;
  /** The time and focus the orbit lines and trails were last drawn for. */
  #linesDrawnFor = '';
  /** Whether the camera looked from above last frame (`onAbove`). */
  #above = false;
  /** Each model's parts in the visitor's language, by spacecraft (`setPartTexts`). */
  #partTexts: Readonly<Record<string, readonly PartText[]>> = {};
  /** The spacecraft whose parts the labels name now, if any. */
  #partsOf: string | undefined;
  #raycaster = new THREE.Raycaster();
  /**
   * Whether the model hides each of its parts, as last checked, and from where (the camera
   * in the model's frame). At most one ray a frame, in turn, and none while the view holds
   * still: through the ISS's 195,000 triangles, a ray for every part every frame took 7 ms.
   */
  #partsHidden = new Map<string, { hidden: boolean; from: THREE.Vector3 }>();
  #nextPartRay = 0;
  /**
   * Where part labels may go, in CSS px: the room the floating controls leave, less the
   * tool column where it floats over it.
   */
  #room: { box: Box; tools: Box } = {
    box: { left: 0, top: 0, width: 1, height: 1 },
    tools: { left: 0, top: 0, width: 0, height: 0 },
  };

  /** Creates the renderer (WebGPU, or WebGL 2 where WebGPU is missing) and the scene. */
  static async create(options: SceneOptions): Promise<SolarScene> {
    const renderer = new THREE.WebGPURenderer({
      antialias: true,
      logarithmicDepthBuffer: true,
      forceWebGL: options.backend === 'webgl2',
    });
    await renderer.init();
    return new SolarScene(renderer, options);
  }

  private constructor(renderer: THREE.WebGPURenderer, options: SceneOptions) {
    this.#renderer = renderer;
    this.#options = options;
    const style = getComputedStyle(options.container);
    // Colours come from the design tokens (styles.css), like everything else.
    renderer.setClearColor(new THREE.Color(style.getPropertyValue('--color-bg').trim()));
    this.#orbitColor = new THREE.Color(style.getPropertyValue('--color-muted').trim());
    this.#craftColor = new THREE.Color(style.getPropertyValue('--color-craft').trim());

    const canvas = renderer.domElement;
    // Absolutely placed, so the canvas's own size never feeds back into its container's
    // (which the ResizeObserver below follows).
    canvas.style.cssText =
      'position:absolute;inset:0;display:block;width:100%;height:100%;touch-action:none';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', options.label);
    canvas.dataset.backend = this.backend;
    options.container.append(canvas);
    this.#labels = new LabelLayer(options.container);
    if (options.models) {
      // A soft studio surround for the models to reflect (see craft-models.ts), made
      // when the first model arrives: most visits never come that close.
      this.#models = new CraftModels(
        options.models.base,
        options.models.entries,
        () => new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture,
        () => this.refresh(),
      );
    }
    if (options.shapes) {
      this.#shapes = new BodyShapes(options.shapes.base, options.shapes.entries, () =>
        this.refresh(),
      );
    }

    this.#scene.add(new THREE.AmbientLight(0xffffff, AMBIENT_INTENSITY), this.#world);
    this.#world.add(this.#sunLight);
    if (options.sky) this.#sky = this.#skyFor(options.sky);
    this.#sun = this.#add({ id: 'sun', kind: 'planet', name: '', radiusKm: 0, chunks: new Map() });
    // The Sun is the light, so it isn't lit: swap the standard material for a basic one.
    (this.#sun.mesh.material as THREE.Material).dispose();
    this.#sun.mesh.material = new THREE.MeshBasicMaterial();

    this.#camera.position.copy(START_DIRECTION).multiplyScalar(START_DISTANCE_KM);
    this.#controls = new OrbitControls(this.#camera, canvas);
    // The camera always orbits the focus, at the origin: panning would break that.
    this.#controls.enablePan = false;
    this.#controls.enableDamping = true;
    this.#controls.maxDistance = MAX_DISTANCE_KM;
    // A tap picks a body; OrbitControls takes drags, so only a press that stays put counts.
    canvas.addEventListener('pointerdown', (event) => {
      // A second finger makes it a pinch, never a tap, even if the first stays put.
      this.#press = event.isPrimary
        ? { id: event.pointerId, x: event.clientX, y: event.clientY }
        : undefined;
    });
    canvas.addEventListener('pointerup', (event) => this.#tap(event));

    this.#observer = new ResizeObserver(() => this.#resize());
    this.#observer.observe(options.container);
    this.#resize();
  }

  /** The GPU interface actually in use. */
  get backend(): Backend {
    const backend = this.#renderer.backend as { isWebGPUBackend?: boolean };
    return backend.isWebGPUBackend ? 'webgpu' : 'webgl2';
  }

  /** Whether the camera is flying to the focus. */
  get flying(): boolean {
    return this.#flight !== undefined;
  }

  /** The bodies to draw, replacing any before. The Sun is always there. */
  setBodies(
    bodies: readonly SceneBody[],
    sun: { name: string; radiusKm: number; texture: string; rotation?: RotationModel },
  ): void {
    for (const drawn of this.#drawn.filter((d) => d !== this.#sun)) this.#remove(drawn);
    this.#drawn = [this.#sun];
    this.#sun.body = {
      ...this.#sun.body,
      name: sun.name,
      radiusKm: sun.radiusKm,
      rotation: sun.rotation,
    };
    this.#loadTexture(this.#sun.mesh, sun.texture);
    for (const body of bodies) this.#add(body);
    this.#controls.minDistance = sun.radiusKm * 1.5;
    this.#linesDrawnFor = '';
    this.#labels.setNames(this.#drawn.map(({ body }) => body));
  }

  /** Renames bodies, by id (after a language change). */
  setNames(names: Readonly<Record<string, string>>): void {
    for (const drawn of this.#drawn) {
      const name = names[drawn.body.id];
      if (name !== undefined) drawn.body = { ...drawn.body, name };
    }
    this.#labels.setNames(this.#drawn.map(({ body }) => body));
  }

  /**
   * The names and notes of each model's parts, by spacecraft (step 11.2), in the visitor's
   * language: shown in its close-up. Call again after a language change.
   */
  setPartTexts(texts: Readonly<Record<string, readonly PartText[]>>): void {
    this.#partTexts = texts;
    this.#partsOf = undefined; // set again on the next frame
  }

  /** The instant shown, in TDB seconds since J2000. */
  set time(value: number) {
    this.#time = value;
  }

  /** Redraws orbits and trails on the next frame: call when new data has arrived. */
  refresh(): void {
    this.#linesDrawnFor = '';
  }

  /**
   * Selects a body: its label stands out and always shows, and the camera centres on it:
   * a spacecraft with a model close up, on its sunlit side (step 9.4: pinching out shows
   * its neighbourhood). With `fly`, the camera flies there over `FLIGHT_MS` (unless the
   * visitor prefers reduced motion); otherwise it's there on the next frame. With `null`,
   * nothing is selected and the camera stays where it is (ADR 0019): going back is `home`.
   */
  select(id: string | null, fly = true): void {
    this.#selected = id;
    this.#labels.emphasise(id);
    if (id) this.#centreOn(id, fly);
  }

  /**
   * Back to the overview the view opens on: the camera flies to the Sun, from where it
   * started, and turns with the stars again.
   */
  home(fly = true): void {
    this.#focus = 'sun';
    this.#lastSeen = undefined;
    this.#startFlight(fly);
    this.#flight!.home = true;
  }

  /**
   * The top view (step 10.1): flies the camera to straight above the focus, looking down on
   * its orbit's plane (ecliptic north, for the Sun), or back down to the three-quarter view
   * it opens with. The focus and the distance stay; from above the Sun the camera rises
   * enough to show the inner planets (`ABOVE_SUN_RADIUS_KM`). Either way the view keeps its
   * bearing: what was at the top of the screen stays there.
   */
  lookFromAbove(above: boolean): void {
    const position = this.#camera.position;
    const bearing = new THREE.Vector3(position.x, 0, position.z);
    if (bearing.lengthSq() === 0) bearing.set(0, 0, 1);
    bearing.normalize();
    const elevation = radians(above ? 90 - ABOVE_TILT_DEG : START_ELEVATION_DEG);
    const direction = bearing
      .multiplyScalar(Math.cos(elevation))
      .add(new THREE.Vector3(0, Math.sin(elevation), 0));
    let distance = position.length();
    if (above && this.#focus === 'sun') {
      const narrowFov = Math.min(1, this.#width / this.#height) * Math.tan(radians(FOV_DEG / 2));
      distance = Math.max(distance, ABOVE_SUN_RADIUS_KM / narrowFov);
    }
    this.#startFlight(true);
    this.#flight!.aim = { direction, distance };
  }

  /** Centres the camera on `focus`, by a flight (`#fly`) unless it's there already. */
  #centreOn(focus: string, fly: boolean): void {
    const target = this.#drawn.find((drawn) => drawn.body.id === focus);
    if (!target || focus === this.#focus) return;
    this.#focus = focus;
    this.#lastSeen = undefined;
    this.#startFlight(fly);
  }

  #startFlight(fly: boolean): void {
    this.#flight = {
      from: this.#origin,
      turn: this.#world.quaternion.clone(),
      direction: this.#camera.position.clone().normalize(),
      distance: this.#camera.position.length(),
      at: performance.now(),
      still: !fly || matchMedia('(prefers-reduced-motion: reduce)').matches,
    };
  }

  /**
   * Moves the camera `factor` times closer to the focus (2 halves the distance), within
   * the limits a pinch or the wheel have.
   */
  zoomBy(factor: number): void {
    const { minDistance, maxDistance } = this.#controls;
    const distance = this.#camera.position.length() / factor;
    this.#camera.position.setLength(THREE.MathUtils.clamp(distance, minDistance, maxDistance));
  }

  /**
   * Whether the Sun and the planets are drawn at true size only, with no minimum on
   * screen (ADR 0005). Spacecraft keep their markers either way.
   */
  set trueScale(value: boolean) {
    this.#trueScale = value;
  }

  /** Starts drawing every frame. */
  start(): void {
    void this.#renderer.setAnimationLoop(() => this.#frame());
  }

  /** Stops drawing, for when the view is hidden. */
  stop(): void {
    void this.#renderer.setAnimationLoop(null);
  }

  /** Stops drawing and frees the GPU resources; the canvas leaves the page. */
  dispose(): void {
    this.stop();
    this.#observer.disconnect();
    this.#controls.dispose();
    for (const drawn of this.#drawn) this.#remove(drawn);
    if (this.#sky) {
      const material = this.#sky.material as THREE.MeshBasicMaterial;
      material.map?.dispose();
      material.dispose();
    }
    this.#sphere.dispose();
    this.#labels.dispose();
    this.#renderer.dispose();
    this.#renderer.domElement.remove();
  }

  #add(body: SceneBody): Drawn {
    // Spacecraft are a flat dot in their own colour; planets are lit by the Sun.
    const material =
      body.kind === 'spacecraft'
        ? new THREE.MeshBasicMaterial({ color: this.#craftColor })
        : new THREE.MeshStandardMaterial({
            roughness: 1,
            metalness: 0,
            color: body.color ?? 0xffffff,
          });
    const mesh = new THREE.Mesh(this.#sphere, material);
    mesh.name = body.id;
    this.#world.add(mesh);
    if (body.texture) this.#loadTexture(mesh, body.texture);
    if (body.rings) mesh.add(this.#ringsFor(body.radiusKm, body.rings));
    const drawn: Drawn = { body, mesh };
    if (body.orbit || body.localOrbit) {
      // An orbiter's orbit around its planet is in its own colour, like its trail.
      drawn.orbit =
        body.kind === 'spacecraft'
          ? this.#line(ORBIT_POINTS + 1, this.#craftColor, 0.6)
          : this.#line(ORBIT_POINTS + 1, this.#orbitColor, 0.45);
    }
    if (body.kind === 'spacecraft') drawn.trail = this.#line(TRAIL_DAYS + 1, this.#craftColor, 0.6);
    this.#drawn.push(drawn);
    return drawn;
  }

  /** An empty line of up to `points` points, filled in as time and focus change. */
  #line(points: number, color: THREE.Color, opacity: number): THREE.Line {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(points * 3), 3));
    const line = new THREE.Line(
      geometry,
      new THREE.LineBasicMaterial({ color, transparent: true, opacity }),
    );
    // Its bounds change as the focus moves; always draw it.
    line.frustumCulled = false;
    this.#world.add(line);
    return line;
  }

  /**
   * A flat ring in the body's equatorial plane, as a child of its sphere, so it scales
   * and turns with it. Sizes are in body radii (the sphere has radius 1). The texture
   * is a radial strip: its left edge at the inner radius, its right at the outer.
   */
  #ringsFor(radiusKm: number, rings: NonNullable<SceneBody['rings']>): THREE.Mesh {
    const [inner, outer] = [rings.innerKm / radiusKm, rings.outerKm / radiusKm];
    const geometry = new THREE.RingGeometry(inner, outer, 128, 1);
    const position = geometry.getAttribute('position') as THREE.BufferAttribute;
    const uv = geometry.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < position.count; i++) {
      const r = Math.hypot(position.getX(i), position.getY(i));
      uv.setXY(i, (r - inner) / (outer - inner), 0.5);
    }
    // RingGeometry lies in the xy plane; the sphere's equator is its xz plane.
    geometry.rotateX(-Math.PI / 2);
    const material = new THREE.MeshStandardMaterial({
      roughness: 1,
      metalness: 0,
      transparent: true,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(geometry, material);
    this.#loadTexture(ring, rings.texture);
    return ring;
  }

  /**
   * Draws a line solid, or dashed where it's a projection, each dash `DASH_PX` across at
   * `distanceKm` from the camera. A dashed material needs each point's distance along the
   * line, which `computeLineDistances` writes once its points are placed.
   */
  #dash(line: THREE.Line, dashed: boolean, distanceKm: number): void {
    const solid = line.userData.solid as THREE.Material | undefined;
    if (!dashed) {
      if (solid) line.material = solid;
      return;
    }
    if (!solid) {
      const plain = line.material as THREE.LineBasicMaterial;
      line.userData.solid = plain;
      line.userData.dashed = new THREE.LineDashedMaterial({
        color: plain.color,
        transparent: true,
        opacity: plain.opacity,
      });
    }
    const material = line.userData.dashed as THREE.LineDashedMaterial;
    material.dashSize = material.gapSize =
      DASH_PX * unitsPerPixel(distanceKm, FOV_DEG, this.#height);
    line.material = material;
  }

  #remove({ mesh, orbit, trail }: Drawn): void {
    for (const child of mesh.children) {
      if (!(child instanceof THREE.Mesh)) continue;
      child.geometry.dispose();
      (child.material as THREE.MeshStandardMaterial).map?.dispose();
      (child.material as THREE.Material).dispose();
    }
    const material = mesh.material as THREE.MeshStandardMaterial;
    material.map?.dispose();
    material.dispose();
    mesh.removeFromParent();
    for (const line of [orbit, trail]) {
      if (!line) continue;
      line.geometry.dispose();
      for (const material of [line.material, line.userData.solid, line.userData.dashed]) {
        (material as THREE.Material | undefined)?.dispose();
      }
      line.removeFromParent();
    }
  }

  #loadTexture(mesh: THREE.Mesh, file: string): void {
    this.#textures.load(`${this.#options.texturesBase}${file}`, (texture) => {
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 8;
      // A real shape's triangles across the map's edge read past it (u > 1, shape-uv.ts).
      texture.wrapS = THREE.RepeatWrapping;
      const material = mesh.material as THREE.MeshStandardMaterial;
      material.map = texture;
      material.needsUpdate = true;
    });
  }

  #frame(): void {
    const sunAt: Vector3 = [0, 0, 0];
    const states = new Map<string, Vector3>([['sun', sunAt]]);
    for (const { body } of this.#drawn) {
      const at = this.#positionOf(body, this.#time);
      if (at) states.set(body.id, at);
    }
    const focusAt = this.#focusAt(states);
    // Not seen since it became the focus (its year still loading): the view, and a flight
    // to it, wait where they are.
    if (!focusAt && this.#flight) this.#flight.at = performance.now();
    const flight = this.#flight;
    if (flight && focusAt) flight.to ??= this.#flightEnd(focusAt, flight.distance, states);
    // A flight turns with the pair it ends with; otherwise, with the one the camera sees.
    const pair = this.#pairFor(states, flight?.to?.distance ?? this.#camera.position.length());
    const origin = focusAt ? this.#fly(focusAt, pair) : this.#origin;
    this.#origin = origin;

    // Orbits and trails only move when the time or the origin does, not with the camera.
    const linesKey = `${this.#time}|${origin.join()}`;
    const redrawLines = linesKey !== this.#linesDrawnFor;
    this.#linesDrawnFor = linesKey;

    this.#controls.minDistance = this.#closest();
    this.#controls.update();
    this.#camera.updateMatrixWorld();
    this.#eye.copy(this.#camera.position).applyQuaternion(this.#world.quaternion.clone().invert());
    // Close to a spacecraft the near plane must be millimetres; far out, 1 km.
    const near = nearPlaneKm(this.#camera.position.length());
    if (near !== this.#camera.near) {
      this.#camera.near = near;
      this.#camera.updateProjectionMatrix();
    }
    // Close up to a model, orbits and trails would cross the sky as stray lines,
    // hundreds of millions of km away: they step aside (as of last frame's state).
    const closeUp = this.#drawn.find((drawn) => drawn.body.id === this.#focus)?.modelShown;
    for (const drawn of this.#drawn) {
      const { body, mesh, orbit, trail } = drawn;
      const at = states.get(body.id);
      mesh.visible = at !== undefined;
      // Nowhere at this instant: its lines, and its model, would stay where they were
      // last drawn, by whatever the view looks at now.
      if (orbit) orbit.visible = at !== undefined && !closeUp;
      if (trail) trail.visible = at !== undefined && !closeUp;
      if (!at) {
        this.#hideModel(drawn);
        continue;
      }
      mesh.position.set(...toScene(subtract(at, origin)));
      const minimum = MINIMUM_PX[body.id === 'sun' ? 'sun' : body.kind];
      const distance = this.#eye.distanceTo(mesh.position);
      // Spacecraft are markers, not bodies to scale (ADR 0005): true scale leaves them be.
      const trueScale = this.#trueScale && body.kind !== 'spacecraft';
      mesh.scale.setScalar(
        displayRadius(body.radiusKm, distance, FOV_DEG, this.#height, minimum, trueScale),
      );
      if (body.kind === 'spacecraft') this.#showModel(drawn, distance, at, states.get('earth'));
      else if (!drawn.shaped) this.#showShape(drawn, distance);
      if (redrawLines && body.rotation) this.#turn(mesh, body.rotation);
      if (redrawLines && orbit && body.orbit) this.#placeOrbit(orbit, body.orbit, at, origin);
      const parent = body.parent ? states.get(body.parent) : undefined;
      if (redrawLines && parent && body.kind === 'moon') this.#faceParent(mesh, at, parent);
      // A moon's or an orbiter's ellipse is around its planet; a small body's, the Sun's.
      const center = body.parent ? parent : sunAt;
      const ellipse = body.localOrbit?.(this.#time) ?? null;
      if (body.kind === 'spacecraft' && body.localOrbit) {
        // At its planet, its orbit around it says more than a trail of daily points.
        if (orbit) orbit.visible = ellipse !== null && !closeUp;
        if (trail && ellipse) trail.visible = false;
      }
      if (redrawLines && orbit && center && ellipse) {
        this.#placeOrbit(orbit, ellipse, at, origin, center);
      }
      if (redrawLines && trail) this.#placeTrail(trail, body, origin);
      // A projection, not data (ADR 0022): its trail or orbit is dashed.
      const coasting = body.coastsFrom !== undefined && this.#time > body.coastsFrom;
      for (const line of [orbit, trail]) {
        if (!line || (!coasting && !line.userData.solid)) continue;
        this.#dash(line, coasting, distance);
        if (coasting && redrawLines) line.computeLineDistances();
      }
    }
    this.#hideCrowdedMoons();
    this.#sunLight.position.copy(this.#sun.mesh.position);
    // The sky moves with the camera, so it's always as far away: at infinity, in effect.
    this.#sky?.position.copy(this.#eye);
    this.#placeLabels();
    this.#renderer.render(this.#scene, this.#camera);
    const above =
      this.#camera.position.y >
      this.#camera.position.length() * Math.cos(radians(ABOVE_WITHIN_DEG));
    if (above !== this.#above) {
      this.#above = above;
      this.#options.onAbove?.(above);
    }
  }

  /** Where a body is at `t`, heliocentric km; `null` when nothing loaded covers it. */
  #positionOf(body: SceneBody, t: number): Vector3 | null {
    if (body.id === 'sun') return [0, 0, 0];
    if (body.place) return body.place(t);
    const state = stateFromChunks(body.chunks, t);
    return state ? position(state) : null;
  }

  /**
   * The pair the camera turns with when it stands `distanceKm` from the focus (ADR 0019):
   * the focus and its parent, or a pair further up (its parent and the Sun) when that one
   * is a speck from there (`pairInView`); the stars beyond. `null` while a body it needs
   * has no position.
   */
  #pairFor(states: ReadonlyMap<string, Vector3>, distanceKm: number): Pair | null {
    const chain: { body: SceneBody; parent: SceneBody; separation: number }[] = [];
    let body = this.#drawn.find((drawn) => drawn.body.id === this.#focus)?.body;
    for (let id = body && this.#parentOf(body); body && id; id = this.#parentOf(body)) {
      const parent = this.#drawn.find((drawn) => drawn.body.id === id)?.body;
      const [at, parentAt] = [states.get(body.id), states.get(id)];
      if (!parent || !at || !parentAt) return null;
      chain.push({ body, parent, separation: length(subtract(at, parentAt)) });
      body = parent;
    }
    const index = pairInView(
      chain.map(({ separation }) => separation),
      distanceKm,
    );
    if (index < 0) return { key: 'stars', turn: new THREE.Quaternion() };
    const { body: focus, parent } = chain[index]!;
    const axes = this.#pairAxes(focus, parent, states);
    return axes ? { key: `${focus.id}>${parent.id}`, turn: turnInto(axes) } : null;
  }

  /**
   * Turns the world with `pair` (ADR 0019): into its frame as it is now, after how the
   * camera stands in it (`#standing`). A new pair is taken over as the world stands, so
   * the view goes on from there without a jump; without one (no position), it holds.
   */
  #turnWith(pair: Pair | null): void {
    if (!pair) return;
    if (pair.key !== this.#pairKey) {
      // standing · turn = the world's turn now, so nothing moves this frame.
      this.#standing.copy(this.#world.quaternion).multiply(pair.turn.clone().invert());
      this.#pairKey = pair.key;
    }
    this.#world.quaternion.multiplyQuaternions(this.#standing, pair.turn);
  }

  /**
   * The body whose frame the camera turns in when `body` is the focus: a moon's or a
   * satellite's planet, an orbiter's while its track covers the instant, otherwise the
   * Sun; `null` for the Sun itself, which turns with the stars.
   */
  #parentOf(body: SceneBody): string | null {
    if (body.id === 'sun') return null;
    if (!body.parent) return 'sun';
    const orbiting = body.kind !== 'spacecraft' || body.framedByParent;
    return orbiting || body.localOrbit?.(this.#time) ? body.parent : 'sun';
  }

  /**
   * The frame of `focus` and its parent at the shown instant: their relative position, and
   * their relative motion over `PAIR_STEP_S` (forwards, or backwards at the data's end).
   */
  #pairAxes(
    focus: SceneBody,
    parent: SceneBody,
    states: ReadonlyMap<string, Vector3>,
  ): Axes | null {
    const [at, parentAt] = [states.get(focus.id), states.get(parent.id)];
    if (!at || !parentAt) return null;
    const relative = (t: number) => {
      const [a, b] = [this.#positionOf(focus, t), this.#positionOf(parent, t)];
      return a && b ? subtract(a, b) : null;
    };
    const r = subtract(at, parentAt);
    const later = relative(this.#time + PAIR_STEP_S);
    const earlier = later ? null : relative(this.#time - PAIR_STEP_S);
    const motion = later ? subtract(later, r) : earlier ? subtract(r, earlier) : null;
    return motion ? pairFrame(r, motion) : null;
  }

  /** A point in the world's axes, projected to the screen (-1…1; see `Vector3.project`). */
  #project(point: THREE.Vector3): THREE.Vector3 {
    return point.applyQuaternion(this.#world.quaternion).project(this.#camera);
  }

  /**
   * Where the focus is. At an instant it has no position for (a satellite days from its
   * data, a spacecraft past its coverage, a year still loading), where it was last seen,
   * carried along with its parent (`heldFocus`): the view holds, rather than falling back
   * to the Sun, and comes back to the focus once time does. `null` if it hasn't been seen.
   */
  #focusAt(states: ReadonlyMap<string, Vector3>): Vector3 | null {
    const parent = this.#drawn.find((drawn) => drawn.body.id === this.#focus)?.body.parent;
    const parentAt = parent ? states.get(parent) : undefined;
    const at = states.get(this.#focus);
    this.#held = !at;
    if (at) {
      this.#lastSeen = { at, parentAt };
      return at;
    }
    return heldFocus(this.#lastSeen, parentAt);
  }

  /**
   * Moves the camera along a flight, if one is under way, and returns this frame's
   * origin: part of the way from where the flight started to the focus, easing in and
   * out. The distance changes by equal factors (log scale), so a flight from 30 AU to a
   * planet's 12 radii doesn't rush through the last part, and the origin keeps pace
   * with it (`flightOrigin`), so the focus never leaves the view. A spacecraft is seen
   * from outside its distance from the Sun, looking in (`CRAFT_FOCUS_SUN_DISTANCES`).
   * The world turns, at the same pace, from how it was to the frame of the pair the
   * flight ends with (ADR 0019). Without a flight it goes round with the pair (`#turnWith`).
   */
  #fly(focusAt: Vector3, pair: Pair | null): Vector3 {
    const flight = this.#flight;
    if (!flight?.to) {
      this.#turnWith(pair);
      return focusAt;
    }
    const { to } = flight;
    const t = flight.still ? 1 : Math.min(1, (performance.now() - flight.at) / to.ms);
    const eased = t * t * (3 - 2 * t);
    if (pair) {
      this.#world.quaternion.slerpQuaternions(flight.turn, pair.turn, eased);
      this.#pairKey = pair.key;
      this.#standing.identity();
    }
    const along = flight.direction.clone().lerp(to.direction, eased).normalize();
    const distance = flight.distance * (to.distance / flight.distance) ** eased;
    this.#camera.position.copy(along.multiplyScalar(distance));
    if (t === 1) this.#flight = undefined;
    return flightOrigin(flight.from, focusAt, eased, distance, flight.distance, to.distance);
  }

  /**
   * Where a flight to the focus (at `focusAt`) ends, and how long it takes from `from` km.
   * The direction is the camera's, in the frame of the pair it ends with (ADR 0019): kept
   * for a planet, worked out in space for the rest and turned into that frame.
   */
  #flightEnd(focusAt: Vector3, from: number, states: ReadonlyMap<string, Vector3>) {
    const aim = this.#flight?.aim;
    if (aim) return { ...aim, ms: flightMs(aim.distance, from) };
    const target = this.#drawn.find((drawn) => drawn.body.id === this.#focus)!.body;
    let direction = this.#camera.position.clone().normalize();
    /** A direction worked out in space (ecliptic), to turn into the pair's frame. */
    let spaced: Vector3 | undefined;
    let distance = target.radiusKm * FOCUS_DISTANCE_RADII;
    const lengthKm = this.#models?.lengthKm(target.id);
    if (this.#focus === 'sun') {
      distance = START_DISTANCE_KM;
      if (this.#flight?.home) direction = START_DIRECTION.clone();
    } else if (lengthKm) {
      // A spacecraft with a model, close up: the sunlit side, three-quarters on.
      distance = lengthKm * CLOSE_UP_LENGTHS;
      spaced = sunlitSide(focusAt);
    } else if (target.framedByParent && target.parent) {
      // Its planet and its orbit fill the view, lit side on.
      const parent = this.#drawn.find((drawn) => drawn.body.id === target.parent)?.body;
      distance = (parent?.radiusKm ?? 0) * PARENT_FRAMING_RADII;
      spaced = sunlitSide(focusAt);
    } else if (target.kind === 'spacecraft') {
      distance = Math.max(CRAFT_FOCUS_MIN_KM, length(focusAt) * CRAFT_FOCUS_SUN_DISTANCES);
      // Outward from the Sun, tilted up from the ecliptic.
      const outward = Math.hypot(focusAt[0], focusAt[1]) || 1;
      const up = radians(START_ELEVATION_DEG);
      const ecliptic: Vector3 = [
        (Math.cos(up) * focusAt[0]) / outward,
        (Math.cos(up) * focusAt[1]) / outward,
        Math.sin(up),
      ];
      spaced = ecliptic;
    }
    if (spaced) {
      const turn = this.#pairFor(states, distance)?.turn ?? this.#world.quaternion;
      direction = new THREE.Vector3(...toScene(spaced)).applyQuaternion(turn);
    }
    return { direction, distance, ms: flightMs(distance, from) };
  }

  /** How close the camera may come to the focus: outside a planet, or a model's length. */
  #closest(): number {
    const focus = this.#drawn.find((drawn) => drawn.body.id === this.#focus)?.body;
    if (!focus) return CRAFT_MIN_DISTANCE_KM;
    if (focus.radiusKm > 0) return focus.radiusKm * 1.5;
    const lengthKm = this.#models?.lengthKm(focus.id);
    return lengthKm ? lengthKm * MODEL_MIN_DISTANCE_LENGTHS : CRAFT_MIN_DISTANCE_KM;
  }

  /**
   * Swaps a spacecraft's marker for its model once the model, at true size, is bigger
   * on screen than the marker (ADR 0005). Loading starts a little earlier, when it's
   * about a pixel across, or as soon as it's the focus.
   */
  #showModel(drawn: Drawn, distance: number, at: Vector3, earth: Vector3 | undefined): void {
    const { id } = drawn.body;
    const lengthKm = this.#models?.lengthKm(id);
    if (!lengthKm || !this.#models) return;
    const wanted = this.#focus === id || apparentPx(lengthKm, distance, FOV_DEG, this.#height) >= 1;
    // A model loaded earlier is still placed, and hidden, when no longer wanted: left
    // alone, it would stay where it was last drawn, by the next focus.
    const model = wanted ? this.#models.get(id) : this.#models.loaded(id);
    const shows =
      model !== undefined &&
      drawn.mesh.visible &&
      modelShows(lengthKm, distance, FOV_DEG, this.#height);
    if (model) {
      if (!model.parent) this.#world.add(model);
      model.visible = shows;
      model.position.copy(drawn.mesh.position);
      // Antenna to Earth, the Sun across the arrays (core/attitude.ts).
      if (shows && earth) {
        const { x, y, z } = defaultAttitude(at, earth, this.#models.pointing(id));
        const axis = (v: Vector3) => new THREE.Vector3(...toScene(v));
        model.quaternion.setFromRotationMatrix(
          new THREE.Matrix4().makeBasis(axis(x), axis(y), axis(z)),
        );
      }
    }
    drawn.modelShown = shows;
    if (shows) drawn.mesh.visible = false;
  }

  /** Hides a spacecraft's model, if it has loaded: for an instant it has no position. */
  #hideModel(drawn: Drawn): void {
    const model = this.#models?.loaded(drawn.body.id);
    if (model) model.visible = false;
    drawn.modelShown = false;
  }

  /**
   * Swaps an irregular body's sphere for its real shape (`BodyShapes`) once it's drawn at
   * its true size and big enough on screen for the shape to tell: from then on, for good.
   */
  #showShape(drawn: Drawn, distance: number): void {
    const { body, mesh } = drawn;
    if (!this.#shapes?.has(body.id) || mesh.scale.x > body.radiusKm) return;
    const px = (2 * body.radiusKm) / unitsPerPixel(distance, FOV_DEG, this.#height);
    if (px < SHAPE_MIN_PX) return;
    const geometry = this.#shapes.geometry(body.id);
    if (!geometry) return;
    mesh.geometry = geometry;
    drawn.shaped = true;
  }

  /** A press that didn't move picks the body under it, if any. */
  #tap(event: PointerEvent): void {
    const press = this.#press;
    this.#press = undefined;
    if (!press || press.id !== event.pointerId) return;
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > TAP_SLOP_PX) return;
    const box = this.#renderer.domElement.getBoundingClientRect();
    const picked = pickAt(this.#onScreen, event.clientX - box.left, event.clientY - box.top);
    if (picked) this.#options.onPick?.(picked);
  }

  /** Where each visible body lands on screen, the selection and spacecraft first. */
  #placeLabels(): void {
    const onScreen: ScreenBody[] = [];
    const point = new THREE.Vector3();
    // Who gets the free spots first: the selection, then the planets (the few anchors
    // the eye finds its way by), then the spacecraft, then the rest. With some 30
    // missions, spacecraft crowd around Earth and yield there rather than hide "Tierra".
    const rank = (body: SceneBody) =>
      body.id === this.#selected
        ? 3
        : body.kind === 'planet'
          ? 2
          : body.kind === 'spacecraft'
            ? 1
            : 0;
    const order = [...this.#drawn].sort((a, b) => rank(b.body) - rank(a.body));
    for (const { body, mesh, modelShown } of order) {
      if (!mesh.visible && !modelShown) continue;
      this.#project(point.copy(mesh.position));
      // Outside -1…1 in depth means behind the camera or past the far plane.
      if (point.z < -1 || point.z > 1) continue;
      const distance = this.#eye.distanceTo(mesh.position);
      const lengthKm = modelShown ? this.#models?.lengthKm(body.id) : undefined;
      onScreen.push({
        id: body.id,
        always: body.id === this.#selected,
        x: ((point.x + 1) / 2) * this.#width,
        y: ((1 - point.y) / 2) * this.#height,
        radius: lengthKm
          ? apparentPx(lengthKm, distance, FOV_DEG, this.#height) / 2
          : mesh.scale.x / unitsPerPixel(distance, FOV_DEG, this.#height),
      });
    }
    this.#onScreen = onScreen;
    // Close up, the card names the spacecraft; a label beside a model that fills the
    // screen would float far off. It can still be tapped.
    const close = this.#drawn.find((drawn) => drawn.body.id === this.#focus)?.modelShown;
    const parts = close ? this.#partsOnScreen(this.#focus) : undefined;
    const partsOf = parts ? this.#focus : undefined;
    if (partsOf !== this.#partsOf) {
      this.#partsOf = partsOf;
      this.#partsHidden.clear();
      this.#labels.setParts(partsOf ? (this.#partTexts[partsOf] ?? []) : []);
    }
    this.#labels.place(
      close ? onScreen.filter(({ id }) => id !== this.#focus) : onScreen,
      this.#width,
      this.#height,
      parts && { pins: parts, room: this.#room.box, obstacles: [this.#room.tools] },
    );
    // For tests and tools: which spacecraft's model fills the view, if any.
    const canvas = this.#renderer.domElement;
    if (close) canvas.dataset.model = this.#focus;
    else delete canvas.dataset.model;
    // Whether the view holds for a focus with no position at this instant (`#focusAt`).
    if (this.#held) canvas.dataset.held = this.#focus;
    else delete canvas.dataset.held;
    // And every model drawn this frame, whatever the focus.
    canvas.dataset.models = this.#world.children
      .filter((object) => object.name.startsWith('model:') && object.visible)
      .map((object) => object.name.slice('model:'.length))
      .join(' ');
  }

  /**
   * Where a spacecraft's parts are pinned on screen (step 11.2), turned with its model,
   * leaving out those the model hides from the camera; `undefined` while it's too small to
   * name them, or the camera is still flying in.
   */
  #partsOnScreen(id: string): ScreenPart[] | undefined {
    const models = this.#models;
    const model = models?.loaded(id);
    const lengthKm = models?.lengthKm(id);
    if (!models || !model || !lengthKm || this.#flight) return undefined;
    const distance = this.#eye.distanceTo(model.position);
    const share =
      apparentPx(lengthKm, distance, FOV_DEG, this.#height) / Math.min(this.#width, this.#height);
    if (share < PARTS_MIN_SHARE) return undefined;
    // The ray below meets the model's meshes where they are this frame.
    model.updateWorldMatrix(true, true);
    const eye = model.worldToLocal(this.#camera.position.clone());
    const labels = models.labels(id);
    const turn = labels[this.#nextPartRay++ % labels.length]?.part;
    const parts: ScreenPart[] = [];
    const pin = new THREE.Vector3();
    for (const { part, at } of labels) {
      // From the model's frame to the world's, then the scene's (the world's turn).
      pin
        .copy(at)
        .applyQuaternion(model.quaternion)
        .add(model.position)
        .applyQuaternion(this.#world.quaternion);
      const last = this.#partsHidden.get(part);
      const stale = part === turn && last && last.from.distanceTo(eye) > PART_RECHECK * lengthKm;
      const seen =
        last && !stale
          ? last
          : { hidden: this.#hides(model, pin, PART_HIDDEN_MARGIN * lengthKm), from: eye };
      this.#partsHidden.set(part, seen);
      if (seen.hidden) continue;
      pin.project(this.#camera);
      if (pin.z < -1 || pin.z > 1) continue;
      parts.push({
        part,
        x: ((pin.x + 1) / 2) * this.#width,
        y: ((1 - pin.y) / 2) * this.#height,
      });
    }
    return parts;
  }

  /** Whether the model stands between the camera and a point (in the scene's axes). */
  #hides(model: THREE.Object3D, point: THREE.Vector3, marginKm: number): boolean {
    const toPoint = point.clone().sub(this.#camera.position);
    const far = toPoint.length() - marginKm;
    if (far <= 0) return false;
    this.#raycaster.set(this.#camera.position, toPoint.normalize());
    this.#raycaster.far = far;
    return this.#raycaster.intersectObject(model, true).length > 0;
  }

  /**
   * Writes an orbit's points relative to the focus, in 64-bit before the GPU's 32. The
   * line passes through the planet, densest there (`orbitPathThrough`).
   */
  #placeOrbit(
    line: THREE.Line,
    elements: OrbitalElements,
    at: Vector3,
    origin: Vector3,
    center: Vector3 = [0, 0, 0],
  ): void {
    const vertices = line.geometry.getAttribute('position') as THREE.BufferAttribute;
    // Elements are around `center` (the Sun, or a moon's planet).
    orbitPathThrough(elements, ORBIT_POINTS, subtract(at, center)).forEach((point, i) => {
      vertices.setXYZ(i, ...toScene(subtract(add(point, center), origin)));
    });
    vertices.needsUpdate = true;
  }

  /**
   * Turns a moon so the same face looks at its planet, as tidally locked moons do: its
   * longitude 0 towards the planet, its pole as near ecliptic north as that allows.
   */
  #faceParent(mesh: THREE.Mesh, at: Vector3, parent: Vector3): void {
    const meridian = normalize(subtract(parent, at));
    const north: Vector3 = [0, 0, 1];
    const pole = normalize(subtract(north, scale(meridian, dot(north, meridian))));
    const [x, y, z] = sphereBasis({ pole, meridian, east: cross(pole, meridian) }).map(
      (axis) => new THREE.Vector3(...axis),
    ) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
    mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  }

  /**
   * Hides moons (and their orbits) drawn as markers too close to their planet on screen
   * to tell apart (`moonCrowds`). The moon in view never hides.
   */
  #hideCrowdedMoons(): void {
    const [moon, planet] = [new THREE.Vector3(), new THREE.Vector3()];
    for (const drawn of this.#drawn) {
      // Spacecraft are what the app is about: never hidden beside their planet.
      if (drawn.body.kind !== 'moon' || !drawn.body.parent || !drawn.mesh.visible) continue;
      if (drawn.body.id === this.#focus) continue;
      const parent = this.#drawn.find((other) => other.body.id === drawn.body.parent);
      if (!parent?.mesh.visible) continue;
      this.#project(moon.copy(drawn.mesh.position));
      this.#project(planet.copy(parent.mesh.position));
      const apartPx = Math.hypot(
        ((moon.x - planet.x) / 2) * this.#width,
        ((moon.y - planet.y) / 2) * this.#height,
      );
      const distance = this.#eye.distanceTo(parent.mesh.position);
      const planetPx = parent.mesh.scale.x / unitsPerPixel(distance, FOV_DEG, this.#height);
      const enlarged = drawn.mesh.scale.x > drawn.body.radiusKm;
      const shows = !moonCrowds(enlarged, apartPx, planetPx, MOON_CLEARANCE_PX);
      drawn.mesh.visible = shows;
      if (drawn.orbit) drawn.orbit.visible &&= shows;
    }
  }

  /**
   * The Milky Way behind everything: a sphere seen from inside, drawn first and never
   * hiding anything. The texture is in galactic coordinates (the band along its middle,
   * the galactic centre at its centre), so it's turned to put that band on the real
   * galactic plane and its centre towards Sagittarius. It's artwork, not a star
   * catalogue: individual stars aren't the real ones (docs/guides/scene.md).
   */
  #skyFor(file: string): THREE.Mesh {
    const material = new THREE.MeshBasicMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      color: new THREE.Color(SKY_BRIGHTNESS, SKY_BRIGHTNESS, SKY_BRIGHTNESS),
    });
    const sky = new THREE.Mesh(this.#sphere, material);
    sky.name = 'sky';
    sky.renderOrder = -1;
    sky.frustumCulled = false;
    sky.scale.setScalar(SKY_DISTANCE_KM);
    const { centre, north, east } = galacticAxes();
    const [x, y, z] = sphereBasis({ pole: north, meridian: centre, east }).map(
      (axis) => new THREE.Vector3(...axis),
    ) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
    sky.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    this.#loadTexture(sky, file);
    // In the world, so the stars turn with it: they drift as the camera goes round.
    this.#world.add(sky);
    return sky;
  }

  /** Tilts and spins a body's sphere to how it stands at the shown instant. */
  #turn(mesh: THREE.Mesh, rotation: RotationModel): void {
    const [x, y, z] = sphereBasis(bodyAxes(rotation, this.#time)).map(
      (axis) => new THREE.Vector3(...axis),
    ) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
    mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  }

  /** A spacecraft's last `TRAIL_DAYS`, relative to the focus. */
  #placeTrail(line: THREE.Line, body: SceneBody, origin: Vector3): void {
    const vertices = line.geometry.getAttribute('position') as THREE.BufferAttribute;
    const points =
      body.coastsFrom !== undefined && this.#time > body.coastsFrom
        ? this.#coastTrail(body, body.coastsFrom)
        : trailPoints(body.chunks, this.#time);
    points.forEach((point, i) => vertices.setXYZ(i, ...toScene(subtract(point, origin))));
    vertices.needsUpdate = true;
    line.geometry.setDrawRange(0, points.length);
  }

  /**
   * A coasting spacecraft's last `TRAIL_DAYS`, from its projection: a point a day back to
   * where its data ended, and the instant shown.
   */
  #coastTrail(body: SceneBody, from: number): Vector3[] {
    const times: number[] = [];
    for (let days = TRAIL_DAYS - 1; days > 0; days--) {
      const t = this.#time - days * 86_400;
      if (t > from) times.push(t);
    }
    return [Math.max(from, this.#time - TRAIL_DAYS * 86_400), ...times, this.#time]
      .map((t) => this.#positionOf(body, t))
      .filter((point): point is Vector3 => point !== null);
  }

  #resize(): void {
    const { clientWidth: width, clientHeight: height } = this.#options.container;
    if (width === 0 || height === 0) return;
    this.#width = width;
    this.#height = height;
    this.#renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.#renderer.setSize(width, height, false);
    this.#camera.aspect = width / height;
    // The focus sits in the middle of the room the floating controls leave (`--hud-top`
    // and `--hud-bottom`, as the map does), not of the screen: on a phone the time dock
    // takes more of the bottom than the header of the top.
    const style = getComputedStyle(this.#options.container);
    const hud = (edge: string) => parseFloat(style.getPropertyValue(`--hud-${edge}`)) || 0;
    const shift = Math.round((hud('bottom') - hud('top')) / 2);
    this.#camera.setViewOffset(width, height, 0, shift, width, height);
    const tools = TOOLS_MARGIN_PX + (parseFloat(style.getPropertyValue('--tools-width')) || 0);
    const toolsTop = parseFloat(style.getPropertyValue('--tools-top')) || 0;
    this.#room = {
      box: {
        left: hud('left'),
        top: hud('top'),
        width: width - hud('left') - hud('right'),
        height: height - hud('top') - hud('bottom'),
      },
      tools: { left: width - tools, top: 0, width: tools, height: toolsTop + TOOLS_HEIGHT_PX },
    };
    this.#camera.updateProjectionMatrix();
  }
}

/**
 * The turn that takes the world into a pair's frame (ADR 0019), as the camera sees it:
 * the frame's x to the right, its z (the orbit's normal) up and its y, the way the body
 * goes, into the screen. The camera's start position looks along the body's motion.
 */
function turnInto({ x, y, z }: Axes): THREE.Quaternion {
  const axis = (v: Vector3) => new THREE.Vector3(...toScene(v));
  const frame = new THREE.Matrix4().makeBasis(axis(x), axis(z), axis(scale(y, -1)));
  return new THREE.Quaternion().setFromRotationMatrix(frame).invert();
}

/**
 * Where to look at a spacecraft at `at` from for a close-up, as a unit vector from it:
 * `CLOSE_UP_PHASE_DEG` round from the Sun's direction, within the ecliptic, then up.
 */
function sunlitSide(at: Vector3): Vector3 {
  const toSun = normalize(scale(at, -1));
  const across = normalize(cross([0, 0, 1], toSun));
  const phase = radians(CLOSE_UP_PHASE_DEG);
  const flat = normalize(add(scale(toSun, Math.cos(phase)), scale(across, Math.sin(phase))));
  const up = radians(CLOSE_UP_ELEVATION_DEG);
  return normalize(add(scale(flat, Math.cos(up)), [0, 0, Math.sin(up)]));
}

/** How long a flight from `fromKm` to `toKm` away takes: longer the more decades it crosses. */
function flightMs(toKm: number, fromKm: number): number {
  const decades = Math.abs(Math.log10(toKm / fromKm));
  return Math.min(FLIGHT_MS.max, FLIGHT_MS.min + FLIGHT_MS.perDecade * decades);
}
