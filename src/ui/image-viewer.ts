import { LitElement, css, html, nothing } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { msg, str, updateWhenLocaleChanges } from '@lit/localize';
import { LICENCES, type GalleryImage } from '../core/gallery.ts';
import { localized } from '../i18n/localization.ts';
import { glass } from './glass.ts';
import { icons } from './icons.ts';

/** How far a finger must travel sideways, in CSS pixels, to count as a swipe. */
const SWIPE_PX = 50;

/**
 * @component A mission's pictures, one at a time, filling the screen: a native modal
 * `<dialog>` (focus and the inert page come with it) with the picture, its caption, its
 * credit linked to its source, and its licence. Arrows (buttons or the keyboard) or a
 * swipe go to the previous or next picture; Escape or × closes it, and focus goes back
 * to whatever opened it.
 *
 * Properties: `images` (`GalleryImage`s whose `file` is a URL).
 * Methods: `open(index)`.
 */
@customElement('image-viewer')
export class ImageViewer extends LitElement {
  /** The pictures to step through. */
  @property({ attribute: false }) images: GalleryImage[] = [];
  /** Which one shows. */
  @state() private index = 0;
  /** Whether it's open: a closed viewer holds no picture, so it fetches none. */
  @state() private showing = false;

  @query('dialog') private dialog!: HTMLDialogElement;
  /** What had focus before opening, to give it back on closing. */
  #opener: HTMLElement | null = null;
  /** Where a swipe started, or `null` when no finger is down. */
  #swipeX: number | null = null;

  constructor() {
    super();
    updateWhenLocaleChanges(this);
  }

  /** Shows the picture at `index`. */
  open(index: number): void {
    this.index = index;
    this.showing = true;
    this.#opener = deepActiveElement();
    this.dialog.showModal();
  }

  static override styles = [
    glass,
    css`
      dialog {
        box-sizing: border-box;
        width: 100vw;
        max-width: none;
        height: 100dvh;
        max-height: none;
        margin: 0;
        padding: 0;
        border: 0;
        background: var(--color-bg);
        color: var(--color-text);
        font: 0.85rem/1.45 var(--font-ui);
      }
      dialog[open] {
        display: grid;
        grid-template-rows: auto minmax(0, 1fr) auto;
      }
      dialog::backdrop {
        background: var(--color-bg);
      }
      header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: max(6px, env(safe-area-inset-top)) max(6px, env(safe-area-inset-right)) 0
          max(16px, env(safe-area-inset-left));
        color: var(--color-muted);
        font-variant-numeric: tabular-nums;
      }
      figure {
        display: contents;
      }
      .stage {
        position: relative;
        display: grid;
        place-items: center;
        min-height: 0;
        touch-action: pan-y pinch-zoom;
      }
      img {
        max-width: 100%;
        max-height: 100%;
        width: auto;
        height: auto;
        object-fit: contain;
      }
      .step {
        position: absolute;
        top: 50%;
        translate: 0 -50%;
      }
      .previous {
        left: max(8px, env(safe-area-inset-left));
      }
      .next {
        right: max(8px, env(safe-area-inset-right));
      }
      figcaption {
        max-width: 720px;
        margin: 0 auto;
        padding: 12px max(16px, env(safe-area-inset-right)) max(14px, env(safe-area-inset-bottom))
          max(16px, env(safe-area-inset-left));
      }
      figcaption p {
        margin: 0;
      }
      .credit {
        margin-top: 4px;
        font-size: 0.75rem;
        color: var(--color-muted);
      }
      a {
        color: var(--color-craft);
      }
    `,
  ];

  override render() {
    const image = this.images[this.index];
    const count = this.images.length;
    const close = msg('Cerrar', { id: 'close' });
    return html`<dialog
      aria-label=${msg('Imágenes de la misión', { id: 'viewer-label' })}
      @close=${this.#closed}
      @keydown=${this.#key}
    >
      <header>
        <span
          >${count > 1 ? msg(str`${this.index + 1} de ${count}`, { id: 'viewer-count' }) : ''}</span
        >
        <button
          type="button"
          class="icon-button"
          aria-label=${close}
          title=${close}
          @click=${() => this.dialog.close()}
        >
          ${icons.close()}
        </button>
      </header>
      ${image && this.showing ? this.#figure(image, count) : nothing}
    </dialog>`;
  }

  #figure(image: GalleryImage, count: number) {
    const caption = localized(image.caption);
    const previous = msg('Imagen anterior', { id: 'viewer-previous' });
    const next = msg('Imagen siguiente', { id: 'viewer-next' });
    return html`<figure>
      <div class="stage" @pointerdown=${this.#swipeStart} @pointerup=${this.#swipeEnd}>
        <img
          src=${image.file}
          width=${image.width}
          height=${image.height}
          alt=${caption}
          draggable="false"
        />
        ${
          count > 1
            ? html`<button
                  type="button"
                  class="glass icon-button step previous"
                  aria-label=${previous}
                  title=${previous}
                  @click=${() => this.#step(-1)}
                >
                  ${icons.previous()}
                </button>
                <button
                  type="button"
                  class="glass icon-button step next"
                  aria-label=${next}
                  title=${next}
                  @click=${() => this.#step(1)}
                >
                  ${icons.next()}
                </button>`
            : nothing
        }
      </div>
      <figcaption>
        <p>${caption}</p>
        <p class="credit">${this.#credit(image)}</p>
      </figcaption>
    </figure>`;
  }

  /** "Crédito: NASA/JPL-Caltech (linked to its page) · licence (linked if it has one)". */
  #credit(image: GalleryImage) {
    const url = LICENCES[image.licence];
    const licence =
      image.licence === 'Public domain'
        ? msg('dominio público', { id: 'licence-public-domain' })
        : image.licence;
    return html`${msg('Crédito:', { id: 'viewer-credit' })}
      <a href=${image.source} target="_blank" rel="noopener">${image.credit}</a> ·
      ${url ? html`<a href=${url} target="_blank" rel="noopener">${licence}</a>` : licence}`;
  }

  /** Moves `by` pictures, wrapping around at either end. */
  #step(by: number) {
    const count = this.images.length;
    if (count > 0) this.index = (this.index + by + count) % count;
  }

  #key(event: KeyboardEvent) {
    if (event.key === 'ArrowLeft') this.#step(-1);
    else if (event.key === 'ArrowRight') this.#step(1);
  }

  #swipeStart(event: PointerEvent) {
    this.#swipeX = event.isPrimary ? event.clientX : null;
  }

  #swipeEnd(event: PointerEvent) {
    if (this.#swipeX === null || !event.isPrimary) return;
    const dx = event.clientX - this.#swipeX;
    this.#swipeX = null;
    if (Math.abs(dx) >= SWIPE_PX) this.#step(dx < 0 ? 1 : -1);
  }

  #closed() {
    this.showing = false;
    this.#opener?.focus();
    this.#opener = null;
  }
}

/** The focused element, looking inside shadow roots (the thumbnail in the card's). */
function deepActiveElement(): HTMLElement | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return active instanceof HTMLElement ? active : null;
}

declare global {
  interface HTMLElementTagNameMap {
    'image-viewer': ImageViewer;
  }
}
