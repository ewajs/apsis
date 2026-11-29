/**
 * When a new version of the app may take over the open page (ADR 0018): the new service
 * worker waits until a moment a reload can't spoil, and Apsis reloads itself at most
 * once in a while, so it can never loop. Pure: the edge (main.ts) reads the clock, the
 * page and the views, and passes what it saw in. See docs/guides/ui-shell.md.
 */

/** How often the open app asks whether there's a new version, in ms. */
export const UPDATE_CHECK_MS = 30 * 60_000;
/** How long without a touch, a key or the mouse counts as a safe moment, in ms. */
export const UPDATE_IDLE_MS = 60_000;
/** Apsis reloads itself at most once per tab in this long, in ms, so it can never loop. */
export const RELOAD_GAP_MS = 10 * 60_000;

/** What the page is doing when a waiting update asks whether it may apply. */
export type UpdateMoment = {
  /** Whether a new version waits, or has taken over already and the page needs a reload. */
  pending: boolean;
  /** Whether the page is on screen. */
  visible: boolean;
  /**
   * Whether a reload would interrupt something the address can't bring back: a finger or
   * the mouse held down (a drag, the time slider), a camera flight, a close-up, AR.
   */
  busy: boolean;
  /** Whether time is playing faster than the clock: the visitor is watching it move. */
  playing: boolean;
  /** How long since the last input, or since the page came back on screen, in ms. */
  idleMs: number;
  /** Whether the page has just come back on screen (and not from an AR viewer). */
  returned: boolean;
};

/**
 * Whether a waiting update may apply now: on screen, nothing under way, and either the
 * page has just come back or nobody has touched it for {@link UPDATE_IDLE_MS} while
 * nothing plays. A page coming back may reload while playing: nobody was watching.
 * @example updateNow({ pending: true, visible: true, busy: false, playing: false, idleMs: 0, returned: true }) // true
 */
export function updateNow(moment: UpdateMoment): boolean {
  if (!moment.pending || !moment.visible || moment.busy) return false;
  return moment.returned || (!moment.playing && moment.idleMs >= UPDATE_IDLE_MS);
}

/**
 * Whether Apsis may reload itself now, given when it last did in this tab.
 * @param lastMs When it last reloaded itself (`Date.now()` ms); `null` for never, or not known.
 * @param nowMs The time now, on the same clock.
 */
export function reloadAllowed(lastMs: number | null, nowMs: number): boolean {
  // A clock set back since then can't hold reloads off until it catches up.
  return lastMs === null || nowMs < lastMs || nowMs - lastMs >= RELOAD_GAP_MS;
}
