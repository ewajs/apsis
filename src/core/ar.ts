/**
 * Handing a model to a phone's own AR viewer (ADR 0014). Pure: names and URLs in, names
 * and URLs out.
 */

/**
 * The two sizes a spacecraft comes in for AR: `room`, 1 m along its longest side, that
 * the viewer lets you resize; `real`, its true size, locked so it stays true.
 */
export type ArSize = 'room' | 'real';

/** How long a spacecraft or a body is in its `room` size, in metres. */
export const ROOM_LENGTH_M = 1;

/**
 * The longest spacecraft offered at its real size: beyond it (Tiangong, the ISS) a model
 * outgrows any room, so only the 1 m size is offered.
 */
export const REAL_SIZE_MAX_M = 35;

/**
 * The AR sizes a thing is offered in: a spacecraft up to `REAL_SIZE_MAX_M` long in both,
 * anything bigger (and every natural body) at 1 m only.
 * @example arSizes(20, 'spacecraft') // ['room', 'real']
 */
export function arSizes(lengthM: number, kind: 'spacecraft' | 'body'): ArSize[] {
  return kind === 'spacecraft' && lengthM <= REAL_SIZE_MAX_M ? ['room', 'real'] : ['room'];
}

/**
 * How this phone shows AR (ADR 0014), for a card: links that open Android's Scene Viewer
 * (by size), or buttons for Quick Look on an iPhone, opened from the page.
 */
export type ArOffer = { sizes: ArSize[] } & (
  { viewer: 'scene-viewer'; href: Partial<Record<ArSize, string>> } | { viewer: 'quick-look' }
);

/** The natural bodies' AR copies (`npm run globes`): each one's real longest dimension. */
export type BodyArIndex = { version: 1; bodies: { id: string; lengthM: number }[] };

/** Checks a parsed `models/ar/bodies.json` and returns it typed; throws if it isn't one. */
export function parseBodyArIndex(data: unknown): BodyArIndex {
  const ok =
    typeof data === 'object' &&
    data !== null &&
    (data as BodyArIndex).version === 1 &&
    Array.isArray((data as BodyArIndex).bodies) &&
    (data as BodyArIndex).bodies.every(
      (body) =>
        typeof body?.id === 'string' &&
        typeof body.lengthM === 'number' &&
        Number.isFinite(body.lengthM) &&
        body.lengthM > 0,
    );
  if (!ok)
    throw new Error('models/ar/bodies.json: needs { version: 1, bodies: [{ id, lengthM }] }');
  return data as BodyArIndex;
}

/**
 * A model's AR file, relative to the AR folder (`models/ar/`): GLB for Android's Scene
 * Viewer, USDZ for the iPhone's Quick Look, both made by `npm run models`.
 * @example arFile('iss', 'room', 'usdz') // 'iss-1m.usdz'
 */
export function arFile(id: string, size: ArSize, format: 'glb' | 'usdz'): string {
  return `${id}${size === 'room' ? '-1m' : ''}.${format}`;
}

/**
 * The scale of the `room` size, as the n of "1:n", for something `lengthM` long: whole for
 * a spacecraft, three significant digits from a thousand up (a planet's is a round figure).
 * @example roomScale(109) // 109
 * @example roomScale(273_549_998) // 274_000_000
 */
export function roomScale(lengthM: number): number {
  const n = lengthM / ROOM_LENGTH_M;
  return n < 1000 ? Math.max(1, Math.round(n)) : Number(n.toPrecision(3));
}

/**
 * The link that opens a GLB in Android's Scene Viewer, in AR where the phone can; back
 * in the browser at `fallbackUrl` if the viewer isn't there. The real size can't be
 * resized; the room size can.
 * @param glbUrl An absolute https URL: Scene Viewer is another app and fetches it itself.
 * @param title Shown in the viewer: the name and the size.
 * @example sceneViewerUrl('https://x/juno.glb', 'Juno', 'https://x/', 'real') // 'intent://arvr.google.com/…'
 */
export function sceneViewerUrl(
  glbUrl: string,
  title: string,
  fallbackUrl: string,
  size: ArSize,
): string {
  // Built by hand: core runs without the browser's URL helpers (tsconfig.core.json).
  const query = Object.entries({
    file: glbUrl,
    mode: 'ar_preferred',
    title,
    resizable: size === 'room' ? 'true' : 'false',
  })
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join('&');
  return (
    `intent://arvr.google.com/scene-viewer/1.0?${query}` +
    '#Intent;scheme=https;package=com.google.android.googlequicksearchbox;' +
    'action=android.intent.action.VIEW;' +
    `S.browser_fallback_url=${encodeURIComponent(fallbackUrl)};end;`
  );
}

/**
 * The address Quick Look opens a USDZ at: the real size locked against pinching
 * (`allowsContentScaling=0`, read by Quick Look from the fragment), the room size free.
 * @example quickLookHref('https://x/iss.usdz', 'real') // 'https://x/iss.usdz#allowsContentScaling=0'
 */
export function quickLookHref(usdzUrl: string, size: ArSize): string {
  return size === 'real' ? `${usdzUrl}#allowsContentScaling=0` : usdzUrl;
}
