import { css } from 'lit';

/**
 * The card's look (`object-card`): the header, the rows of numbers, the story behind
 * "More" on a phone, the thumbnails, the folded pill, the AR buttons (`ar-actions.ts`).
 * Used beside `glass`.
 */
export const cardStyles = css`
  :host {
    display: block;
  }
  article {
    display: flex;
    flex-direction: column;
    max-height: inherit;
    box-sizing: border-box;
    padding: 14px 16px 16px;
    border-radius: 18px;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  header {
    display: flex;
    align-items: flex-start;
    gap: 8px;
  }
  header div {
    flex: 1;
    min-width: 0;
  }
  h2 {
    margin: 4px 0 2px;
    font: 600 1.15rem var(--font-display);
    letter-spacing: 0.02em;
  }
  .up {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    min-height: 44px;
    margin: -10px 0 -10px -12px;
    padding: 0 10px 0 4px;
    border: 0;
    background: none;
    color: var(--color-muted);
    font: inherit;
    font-size: 0.82rem;
    cursor: pointer;
  }
  .up:hover {
    color: var(--color-text);
  }
  .about {
    margin: 0;
    font-size: 0.82rem;
    color: var(--color-muted);
  }
  .status {
    color: var(--color-craft);
  }
  .close {
    flex: none;
    margin: -6px -8px 0 0;
  }
  .close + .close {
    margin-left: -4px;
  }
  .folded {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    max-width: 100%;
    padding: 0 4px 0 0;
  }
  .unfold {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    height: 44px;
    padding: 0 10px 0 16px;
    border: 0;
    border-radius: 999px;
    background: none;
    color: inherit;
    font: 600 0.95rem var(--font-display);
    cursor: pointer;
  }
  .unfold small.estimate {
    flex: none;
    font: 600 0.62rem var(--font-display);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--color-sun);
  }
  .unfold span:not(.visually-hidden) {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  dl {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px 12px;
    margin: 14px 0 0;
  }
  dt {
    font-size: 0.72rem;
    color: var(--color-muted);
  }
  dd {
    margin: 2px 0 0;
    font-variant-numeric: tabular-nums;
  }
  .action {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    width: 100%;
    min-height: 44px;
    margin-top: 14px;
    border: 1px solid var(--glass-line);
    border-radius: 999px;
    background: rgb(255 255 255 / 0.06);
    color: var(--color-text);
    font: 600 0.88rem var(--font-ui);
    cursor: pointer;
  }
  .actions {
    display: flex;
    gap: 8px;
    margin-top: 14px;
  }
  .actions .action {
    flex: 1;
    margin-top: 0;
  }
  a.action {
    text-decoration: none;
  }
  /* An AR size: its name, and under it what to expect (scale, or dimensions). */
  .action.ar {
    flex-direction: column;
    gap: 2px;
    padding: 8px 10px;
    border-radius: 16px;
    text-align: center;
  }
  .action.ar small {
    font-weight: 400;
    font-size: 0.72rem;
    color: var(--color-muted);
  }
  .note {
    margin: 10px 0 0;
    font-size: 0.72rem;
    color: var(--color-muted);
  }
  /* A position that isn't measured (a flight plan, ADR 0022): said where it shows. */
  .note.estimate {
    color: var(--color-sun);
  }
  .credit {
    margin: 12px 0 0;
    font-size: 0.72rem;
    color: var(--color-muted);
  }
  .none {
    margin: 14px 0 0;
    color: var(--color-muted);
  }
  .milestones {
    margin: 14px 0 0;
    padding: 0;
    list-style: none;
    font-size: 0.85rem;
  }
  .milestones li + li {
    margin-top: 8px;
  }
  .milestones span {
    display: block;
    font-size: 0.72rem;
    color: var(--color-muted);
  }
  .story p {
    margin: 14px 0 0;
    font-size: 0.88rem;
    line-height: 1.45;
  }
  .story ul {
    margin: 10px 0 0;
    padding: 0;
    list-style: none;
  }
  /* Thumbnails, four to a row, square; lazy, so a phone fetches them only once the
     story shows. */
  .story .gallery {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 6px;
    margin-top: 12px;
  }
  .gallery button {
    display: block;
    width: 100%;
    aspect-ratio: 1;
    padding: 0;
    border: 0;
    border-radius: calc(var(--radius) / 2);
    overflow: hidden;
    background: var(--glass-press);
    cursor: pointer;
  }
  .gallery img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  a {
    color: var(--color-craft);
    font-size: 0.85rem;
  }
  .more {
    display: none;
    align-self: flex-start;
    margin-top: 10px;
    padding: 6px 0;
    border: 0;
    background: none;
    color: var(--color-craft);
    font: inherit;
    font-size: 0.85rem;
    cursor: pointer;
  }
  /* A phone keeps the card short above the dock; the story waits behind "More". */
  @media (max-width: 600px) {
    .more {
      display: block;
    }
    .story:not(.open) {
      display: none;
    }
  }
`;
