import { html } from 'lit';
import { msg } from '@lit/localize';
import type { ArOffer, ArSize } from '../core/ar.ts';

/**
 * A card's AR buttons (ADR 0014), one per size offered, each with what to expect (`notes`:
 * the room size's scale, the real size's dimensions). On Android they're links that open
 * Scene Viewer by themselves; on an iPhone, buttons. Either way they fire `ar-view` (detail:
 * the size) from `host`, so the shell knows AR has the screen (and on an iPhone opens it).
 * Styled by `card-styles.ts`.
 */
export function arActions(
  host: HTMLElement,
  offer: ArOffer,
  notes: Partial<Record<ArSize, string>>,
) {
  const labels: Record<ArSize, () => string> = {
    room: () => msg('En tu casa (RA)', { id: 'card-ar' }),
    real: () => msg('Tamaño real (RA)', { id: 'card-ar-real' }),
  };
  return html`<div class="actions">
    ${offer.sizes.map((size) => {
      const content = html`<span>${labels[size]()}</span><small>${notes[size]}</small>`;
      const view = () =>
        host.dispatchEvent(
          new CustomEvent<ArSize>('ar-view', { detail: size, bubbles: true, composed: true }),
        );
      return offer.viewer === 'scene-viewer'
        ? html`<a class="close-up ar" href=${offer.href[size] ?? ''} @click=${view}>${content}</a>`
        : html`<button type="button" class="close-up ar" @click=${view}>${content}</button>`;
    })}
  </div>`;
}
