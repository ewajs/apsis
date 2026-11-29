import { LitElement, css, html, nothing } from 'lit';
import { customElement, property, query } from 'lit/decorators.js';
import { msg, updateWhenLocaleChanges } from '@lit/localize';
import type { Playback, Range } from '../core/playback.ts';
import type { Locale } from '../i18n/localization.ts';
import { glass } from './glass.ts';
import { icons } from './icons.ts';
import type { InfoPanel } from './info-panel.ts';
import type { View } from './view-switch.ts';
import './info-panel.ts';
import './language-switch.ts';
import './time-slider.ts';
import './view-switch.ts';
import './view-tools.ts';
import './body-picker.ts';
import './mission-card.ts';
import type { Card } from './mission-card.ts';
import './object-card.ts';
import type { ObjectCardData } from './object-card.ts';
import type { PickerEntry } from './body-picker.ts';

/**
 * @component The app's frame (the Glass look, after gravitas): the view (slotted in by
 * main.ts: the map or the 3D scene) fills the screen, and everything else floats over
 * it. Top: the name (on phones only for screen readers), the picker, then the view switch, the language and the info button; under
 * them, a notice when there is one. Right edge: the tool column. Bottom: the time dock.
 *
 * Properties: `locale`; `pickerEntries` and `selected`, for the picker; `objectCard`, the
 * selection's card when it's an object (ADR 0020), else `card`, a mission's or a moon's; `tabletop`, whether the AR tabletop is on offer; `view` (the
 * map or the 3D scene); `trueScale` and `mapAtHome`
 * (for the tool column); `fetchedAt` and `version` (for the info panel); `notice`, a short message
 * for the visitor, if any; `playback` and `timeRange`, for the time dock.
 * Events: `body-select` from the picker and the card, `overview` from the card; `locale-change`, `view-change`, `tabletop`, `zoom-by`, `view-home` and
 * `true-scale-change` bubble up from the switches and tools, and `time-play`, `time-pause`, `time-seek` and `time-live` from
 * the time dock.
 */
@customElement('apsis-app')
export class ApsisApp extends LitElement {
  /** The language showing now. */
  @property() locale: Locale = 'es-AR';
  /** When the data shown was fetched from Horizons, ISO 8601. */
  @property() fetchedAt = '';
  /** The app's version, as in package.json. */
  @property() version = '';
  /** Everything the picker lists. */
  @property({ attribute: false }) pickerEntries: PickerEntry[] = [];
  /** The selected body's id, if any. */
  @property() selected: string | null = null;
  /** The selection's card, if it's a mission, a moon or a small body (until step 9.5). */
  @property({ attribute: false }) card: Card | undefined;
  /** The selection's card, if it's an object: the Sun or a planet, for now. */
  @property({ attribute: false }) objectCard: ObjectCardData | undefined;
  /** Which view is showing. */
  @property() view: View = 'map';
  /** Whether the view showing is at true scale. */
  @property({ type: Boolean }) trueScale = false;
  /** Whether the map shows all of itself, centred. */
  @property({ type: Boolean }) mapAtHome = true;
  /** Whether the AR tabletop is on offer on this phone (ADR 0014). */
  @property({ type: Boolean }) tabletop = false;
  /** A short message for the visitor, shown under the top controls. */
  @property() notice = '';
  /** Where time is and how it moves, for the time dock. */
  @property({ attribute: false }) playback: Playback | undefined;
  /** The span there's data for, for the time dock. */
  @property({ attribute: false }) timeRange: Range | undefined;

  @query('info-panel') private info!: InfoPanel;

  constructor() {
    super();
    updateWhenLocaleChanges(this);
  }

  static override styles = [
    glass,
    css`
      :host {
        position: relative;
        display: block;
        height: 100dvh;
        overflow: hidden;
      }
      /* The view: the whole screen, under everything. */
      main {
        position: absolute;
        inset: 0;
        display: grid;
      }
      .top {
        position: absolute;
        top: calc(12px + env(safe-area-inset-top));
        left: calc(12px + env(safe-area-inset-left));
        right: calc(12px + env(safe-area-inset-right));
        display: flex;
        align-items: flex-start;
        gap: 8px;
        pointer-events: none;
      }
      .top > * {
        pointer-events: auto;
      }
      h1 {
        display: flex;
        align-items: center;
        gap: 8px;
        height: 44px;
        margin: 0;
        padding: 0 14px 0 10px;
        font: 600 0.8rem var(--font-display);
        letter-spacing: 0.22em;
      }
      .tagline {
        font: 400 0.82rem var(--font-ui);
        letter-spacing: normal;
        color: var(--color-muted);
      }
      body-picker {
        flex: 0 1 auto;
        min-width: 0;
      }
      /* A phone's top row is for the picker; the name stays for screen readers. */
      @media (max-width: 600px) {
        h1 {
          position: absolute;
          width: 1px;
          height: 1px;
          padding: 0;
          overflow: hidden;
          clip-path: inset(50%);
        }
        .tagline {
          position: absolute;
          width: 1px;
          height: 1px;
          overflow: hidden;
          clip-path: inset(50%);
        }
      }
      .spacer {
        flex: 1;
      }
      .notice {
        position: absolute;
        top: calc(var(--hud-top) + env(safe-area-inset-top));
        left: 50%;
        transform: translateX(-50%);
        max-width: calc(100% - 24px);
        margin: 0;
        padding: 8px 14px;
        font-size: 0.85rem;
        text-align: center;
      }
      .notice:empty {
        visibility: hidden;
      }
      mission-card,
      object-card {
        position: absolute;
        top: calc(var(--hud-top) + env(safe-area-inset-top));
        left: calc(12px + env(safe-area-inset-left));
        width: min(340px, calc(100% - 24px));
        max-height: calc(100% - var(--hud-top) - var(--hud-bottom) - 12px);
      }
      /* On a phone, above the time dock, as short as it can be. */
      @media (max-width: 600px) {
        mission-card,
        object-card {
          top: auto;
          right: calc(12px + env(safe-area-inset-right));
          bottom: calc(var(--hud-bottom) + env(safe-area-inset-bottom));
          width: auto;
          max-height: 55dvh;
        }
      }
      view-tools {
        position: absolute;
        right: calc(12px + env(safe-area-inset-right));
        top: 50%;
        transform: translateY(-50%);
      }
      .dock {
        position: absolute;
        left: calc(12px + env(safe-area-inset-left));
        right: calc(12px + env(safe-area-inset-right));
        bottom: calc(12px + env(safe-area-inset-bottom));
        border-radius: 18px;
      }
      @media (min-width: 760px) {
        .dock {
          left: 50%;
          right: auto;
          width: min(680px, calc(100% - 24px));
          transform: translateX(-50%);
        }
      }
    `,
  ];

  override render() {
    const icon = `${import.meta.env.BASE_URL}icon.svg`;
    const infoLabel = msg('Acerca de Apsis', { id: 'info-open' });
    return html`
      <main><slot></slot></main>
      <div class="top">
        <h1 class="glass pill">
          <img src=${icon} width="26" height="26" alt="" />APSIS
          <span class="tagline">${msg('¿Dónde están ahora?', { id: 'tagline' })}</span>
        </h1>
        <body-picker .entries=${this.pickerEntries} .selected=${this.selected}></body-picker>
        <span class="spacer"></span>
        <view-switch .view=${this.view}></view-switch>
        <language-switch .locale=${this.locale}></language-switch>
        <button
          type="button"
          class="glass pill icon-button"
          aria-label=${infoLabel}
          title=${infoLabel}
          @click=${() => this.info.open()}
        >
          ${icons.info()}
        </button>
      </div>
      <p class="glass pill notice" role="status">${this.notice}</p>
      <view-tools
        .view=${this.view}
        ?trueScale=${this.trueScale}
        ?atHome=${this.mapAtHome}
        ?tabletop=${this.tabletop}
      ></view-tools>
      ${this.card ? html`<mission-card .card=${this.card}></mission-card>` : nothing}
      ${this.objectCard ? html`<object-card .card=${this.objectCard}></object-card>` : nothing}
      <time-slider
        class="glass dock"
        .playback=${this.playback}
        .range=${this.timeRange}
      ></time-slider>
      <info-panel .fetchedAt=${this.fetchedAt} .version=${this.version}></info-panel>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'apsis-app': ApsisApp;
  }
}
