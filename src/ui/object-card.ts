import { LitElement, css, html, nothing } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { msg, str, updateWhenLocaleChanges } from '@lit/localize';
import type { ArOffer } from '../core/ar.ts';
import type { CardGroup, CardMilestone, CardView, LiveRow } from '../core/card.ts';
import type { ModelEntry } from '../core/models.ts';
import type { GalleryImage } from '../core/gallery.ts';
import type { ObjectKind } from '../core/objects.ts';
import type { ShapeEntry } from '../core/shapes.ts';
import { localized, currentLocale } from '../i18n/localization.ts';
import { cardStyles } from './card-styles.ts';
import { formatDistance, formatDuration, formatLooseDate, formatSpeed } from './format.ts';
import { glass } from './glass.ts';
import { icons } from './icons.ts';
import { arActions } from './ar-actions.ts';
import { arRoomNote, arSizeNotes, smallBodyClass } from './messages.ts';
import type { ImageViewer } from './image-viewer.ts';
import './image-viewer.ts';

/**
 * @component The card for every object (ADR 0020): where
 * it is at the displayed instant, what it is, its facts, its pictures, what circles it
 * now and where to read more, all from a `CardView` (`cardView` in `core/card.ts`). Top
 * left on wide screens; above the time dock on phones, short, with the rest behind
 * "More" (its thumbnails load only once that opens). A thumbnail opens `image-viewer`.
 *
 * Properties: `card`: its `view` (see `CardView`) and `ar`, how this phone can show it in
 * AR (ADR 0014), if it can.
 * Events: `body-select` with `null` when closed (closing clears the selection; the 3D
 * camera stays where it is), with the parent's id one level up, or with the id of
 * something that circles it; `overview` one level up from a planet (the whole solar
 * system, ADR 0019); `ar-view` (detail: the size, `room` or `real`) from an AR button.
 */
@customElement('object-card')
export class ObjectCard extends LitElement {
  /** What to show: the card, and how this phone can show it in AR, if it can. */
  @property({ attribute: false }) card: ObjectCardData | undefined;
  /** Whether a phone shows the rest of the card too. */
  @state() private expanded = false;
  /** Whether the card is folded into a pill (name, unfold, ×); the selection stays. */
  @state() private folded = false;
  @query('image-viewer') private viewer!: ImageViewer;

  constructor() {
    super();
    updateWhenLocaleChanges(this);
  }

  static override styles = [
    glass,
    cardStyles,
    css`
      h3 {
        margin: 14px 0 6px;
        font-size: 0.72rem;
        font-weight: 400;
        color: var(--color-muted);
      }
      .story .facts {
        margin-top: 14px;
      }
      .story .down {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin: 0;
        padding: 0;
      }
      .down button {
        min-height: 44px;
        padding: 0 14px;
        border: 1px solid var(--glass-line);
        border-radius: 999px;
        background: rgb(255 255 255 / 0.06);
        color: var(--color-text);
        font: 0.85rem var(--font-ui);
        cursor: pointer;
      }
      .down button:hover {
        background: var(--glass-press);
      }
    `,
  ];

  override willUpdate(changed: Map<PropertyKey, unknown>) {
    if (!changed.has('card')) return;
    const before = changed.get('card') as ObjectCardData | undefined;
    // Each new selection opens whole, with the rest folded on a phone; going close up to a
    // spacecraft's model folds the card out of its way (the visitor can unfold it).
    if (before?.view.id !== this.card?.view.id) {
      this.expanded = false;
      this.folded = Boolean(this.card?.closeUp);
    } else if (!before?.closeUp && this.card?.closeUp) this.folded = true;
  }

  override render() {
    if (!this.card) return nothing;
    const { view, ar } = this.card;
    const close = msg('Quitar la selección', { id: 'picker-clear' });
    const fold = msg('Plegar la ficha', { id: 'card-fold' });
    if (this.folded) return this.#pill(view, close);
    return html`<article class="glass" aria-labelledby="name">
      <header>
        <div>
          ${view.up ? this.#up(view.up) : nothing}
          <h2 id="name">${view.name}</h2>
          <p class="about">${this.#about(view)}</p>
        </div>
        <button
          type="button"
          class="icon-button close"
          aria-label=${fold}
          title=${fold}
          @click=${() => (this.folded = true)}
        >
          ${icons.fold()}
        </button>
        <button
          type="button"
          class="icon-button close"
          aria-label=${close}
          title=${close}
          @click=${() => this.#select(null)}
        >
          ${icons.close()}
        </button>
      </header>
      ${
        view.live
          ? this.#rows(view.live.map((row) => this.#live(row)))
          : html`<p class="none">
              ${msg('Sin posición para esta fecha.', { id: 'card-no-position' })}
            </p>`
      }
      ${view.satellite ? this.#satelliteNote(view.satellite) : nothing}
      ${
        view.estimate
          ? html`<p class="note estimate">
              ${
                view.estimate === 'plan'
                  ? msg('Plan de vuelo: puede cambiar.', { id: 'card-plan' })
                  : msg('Posición proyectada, sin maniobras.', { id: 'card-projection' })
              }
            </p>`
          : nothing
      }
      ${
        view.computed
          ? html`<p class="note">
              ${msg('Posición calculada a partir de elementos orbitales diarios de JPL Horizons.', {
                id: 'card-computed',
              })}
            </p>`
          : nothing
      }
      ${ar ? arActions(this, ar, this.#arNotes(view)) : nothing}
      ${
        view.mission?.last || view.mission?.next
          ? html`<ul class="milestones">
              ${this.#milestone(msg('Último hito', { id: 'card-last' }), view.mission.last)}
              ${this.#milestone(msg('Próximo hito', { id: 'card-next' }), view.mission.next)}
            </ul>`
          : nothing
      }
      <button
        type="button"
        class="more"
        aria-expanded=${this.expanded}
        aria-controls="story"
        @click=${() => (this.expanded = !this.expanded)}
      >
        ${
          this.expanded
            ? msg('Menos', { id: 'card-less' })
            : msg(str`Más sobre ${view.name}`, { id: 'card-more-object' })
        }
      </button>
      <div id="story" class="story ${this.expanded ? 'open' : ''}">
        <p>${view.blurb}</p>
        <div class="facts">${this.#rows(this.#facts(view))}</div>
        ${view.gallery.length > 0 ? this.#gallery(view.gallery) : nothing}
        ${view.down.map((group) => this.#down(group))}
        <ul>
          ${view.links.map(
            (link) =>
              html`<li>
                <a href=${link.url} target="_blank" rel="noopener"
                  >${new URL(link.url).hostname} ↗</a
                >
              </li>`,
          )}
        </ul>
        ${view.shape ? html`<p class="credit">${this.#shapeCredit(view.shape)}</p>` : nothing}
        ${view.model ? html`<p class="credit">${this.#modelCredit(view.model)}</p>` : nothing}
      </div>
    </article>`;
  }

  /** Label and value pairs, two to a row. */
  #rows(rows: [string, string][]) {
    return html`<dl>
      ${rows.map(
        ([term, value]) =>
          html`<div>
            <dt>${term}</dt>
            <dd>${value}</dd>
          </div>`,
      )}
    </dl>`;
  }

  /** A number about where it is now, labelled and formatted. */
  #live(row: LiveRow): [string, string] {
    const locale = currentLocale();
    const au = msg('UA', { id: 'unit-au' });
    switch (row.kind) {
      case 'from-sun':
        return [
          msg('Distancia al Sol', { id: 'card-from-sun' }),
          formatDistance(row.km, locale, au),
        ];
      case 'from-earth':
        return [
          msg('Distancia a la Tierra', { id: 'card-from-earth' }),
          formatDistance(row.km, locale, au),
        ];
      case 'light-time':
        return [
          msg('Una señal desde la Tierra tarda', { id: 'card-light-time' }),
          formatDuration(row.seconds, locale),
        ];
      case 'speed':
        return [
          msg('Velocidad respecto del Sol', { id: 'card-speed' }),
          formatSpeed(row.kmS, locale),
        ];
      case 'altitude':
        return [
          msg('Altura sobre la Tierra', { id: 'card-altitude' }),
          formatDistance(row.km, locale, au),
        ];
      case 'speed-earth':
        return [
          msg('Velocidad respecto de la Tierra', { id: 'card-speed-earth' }),
          formatSpeed(row.kmS, locale),
        ];
      case 'period':
        return [
          msg('Da una vuelta a la Tierra en', { id: 'card-period' }),
          formatDuration(row.seconds, locale),
        ];
    }
  }

  /** Its radius, its facts as written, and its discovery. */
  #facts(view: CardView): [string, string][] {
    const locale = currentLocale();
    const rows: [string, string][] = [];
    if (view.radiusKm !== undefined) {
      const km = new Intl.NumberFormat(locale, {
        style: 'unit',
        unit: 'kilometer',
        maximumFractionDigits: 0,
      });
      rows.push([msg('Radio medio', { id: 'card-radius' }), km.format(view.radiusKm)]);
    }
    rows.push(...view.facts.map(({ label, value }): [string, string] => [label, value]));
    if (view.discovered) {
      const date = formatLooseDate(view.discovered.date, locale);
      rows.push([
        msg('Descubrimiento', { id: 'card-discovered' }),
        `${date} · ${view.discovered.by}`,
      ]);
    }
    return rows;
  }

  /** What circles it now, of one kind, each a button that selects it. */
  #down(group: CardGroup) {
    const titles: Record<ObjectKind, () => string> = {
      star: () => '',
      planet: () => msg('Planetas', { id: 'card-down-planets' }),
      moon: () => msg('Lunas', { id: 'card-down-moons' }),
      small: () => msg('Cuerpos menores', { id: 'card-down-small' }),
      spacecraft: () => msg('Naves en órbita', { id: 'card-down-spacecraft' }),
    };
    const title = titles[group.kind]();
    return html`<h3>${title}</h3>
      <ul class="down" aria-label=${title}>
        ${group.items.map(
          (item) =>
            html`<li>
              <button type="button" @click=${() => this.#select(item.id)}>${item.name}</button>
            </li>`,
        )}
      </ul>`;
  }

  /** The thumbnails, each opening the viewer at its picture. */
  #gallery(images: GalleryImage[]) {
    return html`<ul class="gallery" aria-label=${msg('Imágenes', { id: 'card-gallery' })}>
        ${images.map(
          (image, i) =>
            html`<li>
              <button type="button" @click=${() => this.viewer.open(i)}>
                <img
                  src=${image.thumb}
                  alt=${localized(image.caption)}
                  width="320"
                  height="320"
                  loading="lazy"
                  decoding="async"
                />
              </button>
            </li>`,
        )}
      </ul>
      <image-viewer .images=${images}></image-viewer>`;
  }

  /** The line under the name: what it is. */
  #about(view: CardView) {
    switch (view.kind) {
      case 'star':
        return msg('Nuestra estrella', { id: 'card-star' });
      case 'planet':
        return msg('Planeta', { id: 'card-planet' });
      case 'moon': {
        const parent = view.up && view.up !== 'solar-system' ? view.up.name : '';
        return msg(str`Luna de ${parent}`, { id: 'card-moon-of' });
      }
      case 'small':
        return view.class ? smallBodyClass(view.class) : '';
      case 'spacecraft': {
        if (!view.mission) return '';
        const { agency, target, status } = view.mission;
        return html`${agency} · ${target} ·
          <span class="status">
            ${
              status === 'active'
                ? msg('En curso', { id: 'card-active' })
                : msg('Terminada', { id: 'card-ended' })
            }
          </span>`;
      }
    }
  }

  /** What to expect of each AR size: a spacecraft's scale and dimensions, a body's scale. */
  #arNotes(view: CardView) {
    if (view.model) return arSizeNotes(view.model);
    return view.ar ? { room: arRoomNote(view.ar.lengthM) } : {};
  }

  #milestone(title: string, milestone: CardMilestone | undefined) {
    if (!milestone) return nothing;
    return html`<li>
      <span>${title} · ${formatLooseDate(milestone.date, currentLocale())}</span>
      ${milestone.text}
    </li>`;
  }

  /** Where a satellite's position comes from, and how far to trust it (ADR 0016). */
  #satelliteNote(satellite: NonNullable<CardView['satellite']>) {
    const date = new Intl.DateTimeFormat(currentLocale(), {
      day: 'numeric',
      month: 'long',
      timeZone: 'UTC',
    }).format(satellite.epochMs);
    return html`<p class="note">
      ${
        satellite.current
          ? msg(str`Órbita aproximada, calculada con datos de CelesTrak del ${date}.`, {
              id: 'card-celestrak',
            })
          : msg(
              str`Su órbita se calcula solo unos días antes y después del ${date}, la fecha de sus datos.`,
              { id: 'card-celestrak-window' },
            )
      }
    </p>`;
  }

  /** Who made a spacecraft's model, and its licence; or that we made it, simplified. */
  #modelCredit(model: ModelEntry) {
    if (model.ours) {
      return msg('Modelo 3D simplificado, hecho para Apsis.', { id: 'card-model-ours' });
    }
    const licence =
      model.licence === 'Public domain'
        ? msg('dominio público', { id: 'licence-public-domain' })
        : model.licence;
    return html`${msg('Modelo 3D:', { id: 'card-model' })}
    ${
      model.source
        ? html`<a href=${model.source} target="_blank" rel="noopener">${model.credit}</a>`
        : model.credit
    }
    · ${licence}`;
  }

  /** Where an irregular body's real shape comes from, linked, and under what licence. */
  #shapeCredit(shape: ShapeEntry) {
    if (shape.ours) {
      return msg('Forma 3D aproximada, hecha para Apsis.', { id: 'card-shape-ours' });
    }
    const licence =
      shape.licence === 'Public domain'
        ? msg('dominio público', { id: 'licence-public-domain' })
        : shape.licence;
    return html`${msg('Forma 3D:', { id: 'card-shape' })}
      <a href=${shape.source} target="_blank" rel="noopener">${shape.credit}</a> · ${licence}`;
  }

  /**
   * The folded card: a pill with the name (tap to unfold) and ×; and, for a position that
   * isn't measured (ADR 0022), a word saying what it is, since the note is folded away.
   */
  #pill(view: CardView, close: string) {
    const unfold = msg('Abrir la ficha', { id: 'card-unfold' });
    return html`<div class="glass pill folded">
      <button
        type="button"
        class="unfold"
        aria-expanded="false"
        @click=${() => (this.folded = false)}
      >
        <span class="visually-hidden">${unfold}:</span>
        <span>${view.name}</span>
        ${
          view.estimate
            ? html`<small class="estimate"
                >${
                  view.estimate === 'plan'
                    ? msg('plan', { id: 'card-plan-short' })
                    : msg('proyectada', { id: 'card-projection-short' })
                }</small
              >`
            : nothing
        }
        ${icons.unfold()}
      </button>
      <button
        type="button"
        class="icon-button"
        aria-label=${close}
        title=${close}
        @click=${() => this.#select(null)}
      >
        ${icons.close()}
      </button>
    </div>`;
  }

  /** The way one level up: a button with the parent's name, or the solar system's. */
  #up(up: NonNullable<CardView['up']>) {
    const name = up === 'solar-system' ? msg('Sistema solar', { id: 'card-up-system' }) : up.name;
    const go = () =>
      up === 'solar-system'
        ? this.dispatchEvent(
            new CustomEvent<null>('overview', { detail: null, bubbles: true, composed: true }),
          )
        : this.#select(up.id);
    return html`<button
      type="button"
      class="up"
      title=${msg(str`Subir a ${name}`, { id: 'card-up' })}
      @click=${go}
    >
      ${icons.previous()}<span>${name}</span>
    </button>`;
  }

  /** Selects another object, or clears the selection (`null`). */
  #select(id: string | null) {
    this.dispatchEvent(
      new CustomEvent<string | null>('body-select', { detail: id, bubbles: true, composed: true }),
    );
  }
}

/** What the object card shows: the card, and how this phone can show it in AR. */
export type ObjectCardData = {
  view: CardView;
  ar?: ArOffer | undefined;
  /** Whether the 3D camera goes close up to the object's model: the card folds itself. */
  closeUp?: boolean;
};

declare global {
  interface HTMLElementTagNameMap {
    'object-card': ObjectCard;
  }
}
