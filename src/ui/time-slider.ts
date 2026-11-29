import { LitElement, css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { msg, updateWhenLocaleChanges } from '@lit/localize';
import type { Playback, Range } from '../core/playback.ts';
import { DETENTS, positionOf, rateAt, stepRate } from '../core/speed.ts';
import { currentLocale } from '../i18n/localization.ts';
import { formatInstant, formatRate } from './format.ts';
import { glass } from './glass.ts';
import { icons } from './icons.ts';

/** The speed slider's steps from end to end: positions −1 to 1 in thousandths. */
const SPEED_STEPS = 1_000;

/**
 * @component The time dock (ADR 0011, 0012): a scrubber across the span there's data
 * for, with a mark at today; play or pause, the date and time shown (fixed width,
 * "23 nov 2026 · 20:32") and "Ahora"; and the speed slider (step 10.3): pause in the
 * middle, forwards to the right and backwards to the left, logarithmic, with sticky
 * detents from real time to a year a second (`core/speed.ts`), and the speed it's at.
 * On a phone the speed has a row of its own; wider, it sits between the date and "Ahora".
 *
 * Properties: `playback`, where time is and how it moves; `range`, the span with data
 * (controls are disabled until it's set).
 * Events (intents; the host drives the time controller):
 * `time-play` (detail: rate in simulated seconds per real second, negative backwards; or
 * `null` from the play button, for the host's suggestion), `time-pause`, `time-seek`
 * (detail: an instant, UTC ms), `time-live`.
 */
@customElement('time-slider')
export class TimeSlider extends LitElement {
  /** Where time is and how it moves. */
  @property({ attribute: false }) playback: Playback | undefined;
  /** The span there's data for, in UTC ms. */
  @property({ attribute: false }) range: Range | undefined;

  constructor() {
    super();
    updateWhenLocaleChanges(this);
  }

  static override styles = [
    glass,
    css`
      :host {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr) auto;
        grid-template-areas:
          'track track track'
          'play date now'
          'speed speed speed';
        align-items: center;
        column-gap: 6px;
        padding: 6px 10px 8px;
      }
      @media (min-width: 760px) {
        :host {
          grid-template-columns: auto auto minmax(0, 1fr) auto;
          grid-template-areas:
            'track track track track'
            'play date speed now';
          column-gap: 10px;
        }
      }
      .track {
        grid-area: track;
        position: relative;
        height: 22px;
        margin: 0 4px;
      }
      input[type='range'] {
        position: absolute;
        inset: 0;
        width: 100%;
        margin: 0;
        background: transparent;
        appearance: none;
        -webkit-appearance: none;
        cursor: pointer;
      }
      input[type='range']::-webkit-slider-runnable-track {
        height: 4px;
        border-radius: 4px;
        background: linear-gradient(
          to right,
          var(--color-craft) var(--progress),
          rgba(255, 255, 255, 0.14) var(--progress)
        );
      }
      input[type='range']::-moz-range-track {
        height: 4px;
        border-radius: 4px;
        background: rgba(255, 255, 255, 0.14);
      }
      input[type='range']::-moz-range-progress {
        height: 4px;
        border-radius: 4px;
        background: var(--color-craft);
      }
      input[type='range']::-webkit-slider-thumb {
        -webkit-appearance: none;
        width: 16px;
        height: 16px;
        margin-top: -6px;
        border-radius: 50%;
        background: #fff;
        box-shadow: 0 0 0 4px rgba(92, 200, 255, 0.25);
      }
      input[type='range']::-moz-range-thumb {
        width: 16px;
        height: 16px;
        border: 0;
        border-radius: 50%;
        background: #fff;
        box-shadow: 0 0 0 4px rgba(92, 200, 255, 0.25);
      }
      /* Today, on the track. */
      .today {
        position: absolute;
        top: 6px;
        width: 2px;
        height: 10px;
        border-radius: 2px;
        background: var(--color-sun);
        pointer-events: none;
      }
      .play {
        grid-area: play;
        display: grid;
        place-items: center;
        width: 44px;
        height: 44px;
        border: 0;
        border-radius: 50%;
        background: var(--color-craft);
        color: var(--color-on-accent);
        cursor: pointer;
      }
      .date {
        grid-area: date;
        min-width: 0;
        line-height: 1.15;
        white-space: nowrap;
      }
      .date small {
        display: block;
        font: 600 0.62rem var(--font-display);
        letter-spacing: 0.14em;
        text-transform: uppercase;
        color: var(--color-muted);
      }
      .date small.live {
        color: var(--color-sun);
      }
      time {
        font: 500 0.88rem var(--font-ui);
        font-variant-numeric: tabular-nums;
      }
      .chip {
        grid-area: now;
        position: relative;
        display: flex;
        align-items: center;
        gap: 4px;
        height: 36px;
        padding: 0 10px;
        border: 1px solid var(--glass-line);
        border-radius: 999px;
        background: transparent;
        color: var(--color-text);
        font: 600 0.76rem var(--font-display);
        white-space: nowrap;
        cursor: pointer;
      }
      .chip[aria-pressed='true'] {
        border-color: rgba(255, 181, 71, 0.5);
        color: var(--color-sun);
      }
      /* The speed: a slider with its detents marked, and the speed it's at. */
      .speed {
        grid-area: speed;
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        height: 32px;
      }
      .speed-track {
        position: relative;
        flex: 1;
        height: 28px;
        margin: 0 4px;
      }
      .speed-track input[type='range']::-webkit-slider-runnable-track {
        background: rgba(255, 255, 255, 0.14);
      }
      .detent {
        position: absolute;
        top: 18px;
        width: 2px;
        height: 4px;
        margin-left: -1px;
        border-radius: 1px;
        background: var(--color-muted);
        pointer-events: none;
      }
      /* The pause, in the middle: taller. */
      .detent.pause {
        top: 16px;
        height: 8px;
        background: var(--color-text);
      }
      .rate {
        flex: none;
        min-width: 6.6em;
        font: 600 0.76rem var(--font-display);
        font-variant-numeric: tabular-nums;
        text-align: end;
        white-space: nowrap;
        color: var(--color-muted);
      }
      .rate.moving {
        color: var(--color-text);
      }
      button:disabled,
      input:disabled {
        opacity: 0.5;
        cursor: default;
      }
    `,
  ];

  override render() {
    const playback = this.playback;
    const range = this.range;
    const ready = playback !== undefined && range !== undefined;
    const playing = playback !== undefined && playback.rate !== 0 && !playback.live;
    const following = playback?.live ?? false;
    const span = range ? range.endMs - range.startMs : 1;
    const at = (ms: number) =>
      range ? Math.min(100, Math.max(0, ((ms - range.startMs) / span) * 100)) : 0;
    const today = Date.now();
    const state = following
      ? msg('En vivo', { id: 'time-state-live' })
      : playing
        ? msg('Reproduciendo', { id: 'time-state-playing' })
        : msg('Pausado', { id: 'time-state-paused' });
    return html`
      <div class="track" style="--progress: ${at(playback?.instantMs ?? 0)}%">
        <input
          type="range"
          aria-label=${msg('Fecha mostrada', { id: 'time-instant' })}
          min=${range?.startMs ?? 0}
          max=${range?.endMs ?? 1}
          step="60000"
          .value=${live(String(playback?.instantMs ?? 0))}
          ?disabled=${!ready}
          @input=${this.#seek}
        />
        ${
          range && today >= range.startMs && today <= range.endMs
            ? html`<span class="today" style="left: ${at(today)}%"></span>`
            : nothing
        }
      </div>
      <button
        type="button"
        class="play"
        aria-label=${playing ? msg('Pausar', { id: 'time-pause' }) : msg('Reproducir', { id: 'time-play' })}
        title=${playing ? msg('Pausar', { id: 'time-pause' }) : msg('Reproducir', { id: 'time-play' })}
        ?disabled=${!ready}
        @click=${playing ? this.#pause : this.#play}
      >
        ${playing ? icons.pause() : icons.play()}
      </button>
      <div class="date">
        <small class=${following ? 'live' : ''}>${state}</small>
        <time datetime=${playback ? new Date(playback.instantMs).toISOString() : ''}
          >${playback ? formatInstant(playback.instantMs, currentLocale()) : ''}</time
        >
      </div>
      ${this.#speed(ready)}
      <button
        type="button"
        class="chip"
        aria-pressed=${following}
        ?disabled=${!ready}
        @click=${() => this.#emit('time-live')}
      >
        ${msg('Ahora', { id: 'time-now' })}
      </button>
    `;
  }

  /** The speed slider, its detents (both ways, and the pause), and the speed it's at. */
  #speed(ready: boolean) {
    const rate = this.#rate();
    const label = this.#rateLabel(rate);
    const at = (position: number) => ((position + 1) / 2) * 100;
    const marks = [0, ...DETENTS.flatMap((detent) => [detent, -detent])];
    return html`<div class="speed">
      <div class="speed-track">
        <input
          type="range"
          aria-label=${msg('Velocidad', { id: 'time-speed' })}
          aria-valuetext=${label}
          min=${-SPEED_STEPS}
          max=${SPEED_STEPS}
          step="1"
          .value=${live(String(Math.round(positionOf(rate) * SPEED_STEPS)))}
          ?disabled=${!ready}
          @input=${this.#chooseSpeed}
          @keydown=${this.#stepSpeed}
        />
        ${marks.map(
          (mark) =>
            html`<span
              class="detent ${mark === 0 ? 'pause' : ''}"
              style="left: ${at(positionOf(mark))}%"
            ></span>`,
        )}
      </div>
      <!-- Said by the slider itself (its aria-valuetext): only for the eye. -->
      <span class="rate ${rate === 0 ? '' : 'moving'}" aria-hidden="true">${label}</span>
    </div>`;
  }

  /** "1 día/s", "← 3,5 h/s", "Tiempo real", "Pausa". */
  #rateLabel(rate: number): string {
    if (rate === 0) return msg('Pausa', { id: 'speed-paused' });
    const speed =
      Math.abs(rate) === 1
        ? msg('Tiempo real', { id: 'speed-real-time' })
        : formatRate(rate, currentLocale());
    return rate < 0 ? `← ${speed}` : speed;
  }

  /** The rate time goes at: real time while following now, 0 paused. */
  #rate(): number {
    return this.playback?.rate ?? 0;
  }

  /** Plays at the speed suited to what's in view: the host decides (`null`). */
  #play() {
    this.dispatchEvent(
      new CustomEvent('time-play', { detail: null, bubbles: true, composed: true }),
    );
  }

  #pause() {
    this.#emit('time-pause');
  }

  /** The slider moved: its detent, or the speed between, at once (the pause pauses). */
  #chooseSpeed(event: Event) {
    const input = event.target as HTMLInputElement;
    const rate = rateAt(Number(input.value) / SPEED_STEPS);
    // Sticky: the thumb sits on the detent it snapped to, not under the finger.
    input.value = String(Math.round(positionOf(rate) * SPEED_STEPS));
    this.#setRate(rate);
  }

  /** Arrow keys (and Page Up/Down) step from detent to detent, through the pause. */
  #stepSpeed(event: KeyboardEvent) {
    const direction = (
      {
        ArrowRight: 1,
        ArrowUp: 1,
        PageUp: 1,
        ArrowLeft: -1,
        ArrowDown: -1,
        PageDown: -1,
      } as const
    )[event.key];
    if (direction === undefined) return;
    event.preventDefault();
    this.#setRate(stepRate(this.#rate(), direction));
  }

  #setRate(rate: number) {
    if (rate === this.#rate() && !this.playback?.live) return;
    if (rate === 0) this.#pause();
    else this.#emit('time-play', rate);
  }

  #seek(event: Event) {
    this.#emit('time-seek', Number((event.target as HTMLInputElement).value));
  }

  #emit(type: string, detail?: number) {
    this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'time-slider': TimeSlider;
  }
}
