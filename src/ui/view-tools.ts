import { LitElement, css, html, nothing } from 'lit';
import { customElement, property, query } from 'lit/decorators.js';
import { msg, updateWhenLocaleChanges } from '@lit/localize';
import { glass } from './glass.ts';
import { icons } from './icons.ts';

/**
 * Which view is showing: the 3D scene, or the 2D map where 3D can't start (or `?view=2d`
 * asks for it).
 */
export type View = 'map' | 'scene';

/** How much closer, or farther, each press of + or − goes. */
const ZOOM_STEP = 2;

/**
 * @component The tool column, top right under the header (step 10.2): zoom in and out
 * (only with a mouse or trackpad: on a touch screen, a pinch), home (the whole map; in 3D,
 * back to the Sun's overview, ADR 0019), in 3D the top view, and a menu with the rest: the
 * scale (on the map, log or true distances; in 3D, enlarged or true sizes, ADR 0005) and,
 * on a phone that can, the solar system on a table in AR (ADR 0014).
 *
 * Properties: `view`, which view it's for; `trueScale`, whether true scale is showing;
 * `atHome`, whether the map already shows all of itself; `above`, whether the 3D camera
 * looks from straight above; `tabletop`, whether the AR tabletop is on offer.
 * Events: `tabletop`, `zoom-by` (detail: the factor, 2 is twice as close), `view-home`,
 * `look-from-above` (detail: whether to), and `true-scale-change` (detail: the new
 * `trueScale`).
 */
@customElement('view-tools')
export class ViewTools extends LitElement {
  /** The view showing, which decides the wording. */
  @property() view: View = 'map';
  /** Whether true scale is showing. */
  @property({ type: Boolean }) trueScale = false;
  /** Whether the map shows all of itself, centred: nothing to go back to. */
  @property({ type: Boolean }) atHome = true;
  /** Whether the 3D camera looks from straight above (the top view). */
  @property({ type: Boolean }) above = false;
  /** Whether the AR tabletop is on offer here. */
  @property({ type: Boolean }) tabletop = false;

  @query('[popover]') private menu!: HTMLElement;

  constructor() {
    super();
    updateWhenLocaleChanges(this);
  }

  static override styles = [
    glass,
    css`
      .column {
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: 4px;
      }
      /* A touch screen zooms with a pinch: the buttons would only take room from the view. */
      @media (pointer: coarse) {
        .zoom {
          display: none;
        }
      }
      [popover]:popover-open {
        display: flex;
      }
      /* The menu opens to the column's left, level with its top. */
      [popover] {
        position: fixed;
        inset: auto;
        top: calc(var(--tools-top) + env(safe-area-inset-top));
        right: calc(12px + var(--tools-width) + 8px + env(safe-area-inset-right));
        flex-direction: column;
        gap: 2px;
        max-width: calc(100vw - var(--tools-width) - 44px);
        margin: 0;
        padding: 6px;
        border-radius: 18px;
      }
      [role='menuitem'],
      [role='menuitemcheckbox'] {
        display: flex;
        align-items: center;
        gap: 10px;
        min-height: 44px;
        padding: 0 14px 0 10px;
        border: 0;
        border-radius: 12px;
        background: transparent;
        color: var(--color-text);
        font: 500 0.9rem var(--font-ui);
        text-align: start;
        cursor: pointer;
      }
      .tick {
        display: contents;
        color: var(--color-craft);
      }
      .tick > svg {
        margin-inline-start: auto;
      }
      [aria-checked='false'] .tick > svg {
        visibility: hidden;
      }
      @media (hover: hover) {
        [role='menuitem']:hover,
        [role='menuitemcheckbox']:hover {
          background: var(--glass-press);
        }
      }
    `,
  ];

  override render() {
    const zoomIn = msg('Acercar', { id: 'zoom-in' });
    const zoomOut = msg('Alejar', { id: 'zoom-out' });
    const home =
      this.view === 'map'
        ? msg('Ver todo el mapa', { id: 'map-home' })
        : msg('Volver al sistema solar', { id: 'scene-home' });
    const above = msg('Ver desde arriba', { id: 'look-from-above' });
    const more = msg('Más herramientas', { id: 'tools-more' });
    return html`<div class="glass pill column" role="toolbar" aria-orientation="vertical">
        <button
          type="button"
          class="icon-button zoom"
          title=${zoomIn}
          aria-label=${zoomIn}
          @click=${() => this.#send('zoom-by', ZOOM_STEP)}
        >
          ${icons.zoomIn()}
        </button>
        <button
          type="button"
          class="icon-button zoom"
          title=${zoomOut}
          aria-label=${zoomOut}
          @click=${() => this.#send('zoom-by', 1 / ZOOM_STEP)}
        >
          ${icons.zoomOut()}
        </button>
        <button
          type="button"
          class="icon-button"
          title=${home}
          aria-label=${home}
          ?disabled=${this.view === 'map' && this.atHome}
          @click=${() => this.#send('view-home', undefined)}
        >
          ${icons.recentre()}
        </button>
        ${
          this.view === 'scene'
            ? html`<button
                type="button"
                class="icon-button"
                title=${above}
                aria-label=${above}
                aria-pressed=${this.above}
                @click=${() => this.#send('look-from-above', !this.above)}
              >
                ${icons.above()}
              </button>`
            : nothing
        }
        <button
          type="button"
          class="icon-button"
          title=${more}
          aria-label=${more}
          aria-haspopup="menu"
          popovertarget="tools-menu"
        >
          ${icons.more()}
        </button>
      </div>
      <div id="tools-menu" class="glass" popover role="menu" aria-label=${more}>
        ${this.#scaleItem()}
        ${
          this.tabletop
            ? html`<button
                type="button"
                role="menuitem"
                @click=${() => this.#choose('tabletop', undefined)}
              >
                ${icons.ar()} ${msg('El sistema solar en tu mesa (RA)', { id: 'tabletop-open' })}
              </button>`
            : nothing
        }
      </div>`;
  }

  /** True scale, a setting that stays: checked while it's on, named for what it shows. */
  #scaleItem() {
    const label =
      this.view === 'map'
        ? msg('Distancias reales', { id: 'map-true-distances' })
        : msg('Tamaños reales', { id: 'scene-true-sizes' });
    return html`<button
      type="button"
      role="menuitemcheckbox"
      aria-checked=${this.trueScale}
      @click=${() => this.#choose('true-scale-change', !this.trueScale)}
    >
      ${icons.scale()} ${label}<span class="tick">${icons.check()}</span>
    </button>`;
  }

  /** A menu item's action: the menu closes, and the host acts (and says what changed). */
  #choose<T>(name: string, detail: T) {
    this.menu.hidePopover();
    this.#send(name, detail);
  }

  #send<T>(name: string, detail: T) {
    this.dispatchEvent(new CustomEvent<T>(name, { detail, bubbles: true, composed: true }));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'view-tools': ViewTools;
  }
}
