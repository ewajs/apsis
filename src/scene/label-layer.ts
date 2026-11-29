/**
 * Name tags over the 3D canvas, as plain HTML: crisp at any size, in the visitor's
 * language, and placed with the same `placeLabels` as the 2D map so they never overlap
 * each other or the bodies. In a close-up, the spacecraft's parts too (step 11.2): each a
 * dot where it's pinned and a button beside it that opens a short note. See
 * docs/guides/scene.md.
 */
import type { BodyKind } from '../core/ephemeris.ts';
import { placeLabels, type Box, type LabelRequest } from '../core/labels.ts';

/** Where a body appears on screen this frame, in CSS px from the canvas's top left. */
export type ScreenBody = {
  id: string;
  x: number;
  y: number;
  radius: number;
  /** Its label shows whatever is in the way (the selection's). */
  always?: boolean;
};

/** A part of the close-up's spacecraft, in the visitor's language (step 11.2). */
export type PartText = {
  /** Which part (`PartLabel.part`). */
  part: string;
  /** Its name on the label: "Antena de alta ganancia". */
  name: string;
  /** What it does on this mission, shown when its label is tapped. */
  note: string;
};

/** Where a part is pinned on screen this frame, in CSS px; parts the model hides are left out. */
export type ScreenPart = { part: string; x: number; y: number };

/** Label text: 12 px, as on the map. */
const LABEL_HEIGHT = 16;
/**
 * A part's label, as `placeLabels` sees it: its pill, 24 px tall. The button itself
 * reaches 44 px for a finger (styles.css), over whatever is around it.
 */
const PART_LABEL_HEIGHT = 24;
/** The dot that marks where a part is, its radius in px. */
const PART_DOT_PX = 4;
/** The note's gap from its label, and from the edges of the view, in px. */
const NOTE_GAP_PX = 8;

/** The layer of labels; one per scene. */
export class LabelLayer {
  #root = document.createElement('div');
  #labels = new Map<string, { element: HTMLSpanElement; kind: BodyKind; width: number }>();
  /** What each label showed last frame, so the DOM is only touched on change. */
  #shown = new Map<string, string>();
  /**
   * The close-up's parts: buttons a screen reader and a keyboard reach, unlike the names,
   * so in a layer of their own.
   */
  #partsRoot = document.createElement('div');
  #parts = new Map<
    string,
    {
      dot: HTMLSpanElement;
      button: HTMLButtonElement;
      note: HTMLElement;
      width: number;
      /** Where its dot and button were last frame, so the DOM is only touched on change. */
      shown: string;
    }
  >();

  constructor(container: HTMLElement) {
    this.#root.style.cssText =
      'position:absolute;inset:0;overflow:hidden;pointer-events:none;font:12px var(--font-ui)';
    // The canvas describes the scene for screen readers; the tags would repeat it.
    this.#root.setAttribute('aria-hidden', 'true');
    this.#partsRoot.className = 'part-labels';
    container.append(this.#root, this.#partsRoot);
  }

  /**
   * Sets the parts to name: the close-up's spacecraft's, or none. Each gets a dot, a
   * button and its note, a popover the button opens (Escape or a tap elsewhere closes it).
   */
  setParts(parts: readonly PartText[]): void {
    for (const { dot, button, note } of this.#parts.values()) {
      dot.remove();
      button.remove();
      note.remove();
    }
    this.#parts.clear();
    for (const { part, name, note: text } of parts) {
      const dot = document.createElement('span');
      dot.className = 'part-dot';
      const note = document.createElement('div');
      note.id = `part-note-${part}`;
      note.className = 'part-note';
      note.popover = 'auto';
      const title = document.createElement('strong');
      title.textContent = name;
      const body = document.createElement('p');
      body.textContent = text;
      note.append(title, body);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'part-label';
      button.dataset.part = part;
      button.textContent = name;
      button.setAttribute('popovertarget', note.id);
      for (const element of [dot, button]) element.style.visibility = 'hidden';
      this.#partsRoot.append(dot, button, note);
      this.#parts.set(part, { dot, button, note, width: 0, shown: '' });
    }
  }

  /** Sets or renames the labels; bodies not listed lose theirs. */
  setNames(bodies: readonly { id: string; name: string; kind: BodyKind }[]): void {
    for (const [id, { element }] of this.#labels) {
      if (!bodies.some((body) => body.id === id)) {
        element.remove();
        this.#labels.delete(id);
      }
    }
    for (const { id, name, kind } of bodies) {
      const label = this.#labels.get(id) ?? this.#create(id, kind);
      label.element.textContent = name;
      label.width = 0; // measured on the next frame it's shown
      this.#shown.delete(id);
    }
  }

  /** Sets the label in bold for the selected body, if any; the others back to normal. */
  emphasise(id: string | null): void {
    for (const [labelId, label] of this.#labels) {
      label.element.style.fontWeight = labelId === id ? '600' : '';
      label.width = 0; // bold is wider: measured again
    }
  }

  /**
   * Places this frame's labels. `bodies` are those on screen, most important first; any
   * label not placed (off screen, or no free spot) hides. The close-up's parts in view
   * come before them all, kept inside `room` and off `obstacles` (the floating controls,
   * which would cover their buttons): they're what the close-up is about.
   */
  place(
    bodies: readonly ScreenBody[],
    width: number,
    height: number,
    parts?: { pins: readonly ScreenPart[]; room: Box; obstacles: readonly Box[] },
  ): void {
    const pins = parts?.pins ?? [];
    const pinned = placeLabels(
      pins.map(({ part, x, y }) => ({
        id: part,
        x,
        y,
        radius: PART_DOT_PX,
        width: this.#partWidth(part),
        height: PART_LABEL_HEIGHT,
      })),
      parts?.room ?? { left: 0, top: 0, width, height },
      parts?.obstacles,
    );
    const dots = pins
      .filter(({ part }) => pinned.has(part))
      .map(({ x, y }) => ({
        left: x - PART_DOT_PX,
        top: y - PART_DOT_PX,
        width: 2 * PART_DOT_PX,
        height: 2 * PART_DOT_PX,
      }));
    const requests: LabelRequest[] = bodies.map((body) => ({
      ...body,
      width: this.#width(body.id),
      height: LABEL_HEIGHT,
    }));
    const placed = placeLabels(requests, { left: 0, top: 0, width, height }, [
      ...pinned.values(),
      ...dots,
    ]);
    this.#placeParts(pins, pinned, width, height);
    for (const [id, { element }] of this.#labels) {
      const box = placed.get(id);
      const state = box ? `${Math.round(box.left)},${Math.round(box.top)}` : 'hidden';
      if (this.#shown.get(id) === state) continue;
      this.#shown.set(id, state);
      element.style.visibility = box ? 'visible' : 'hidden';
      if (box) element.style.transform = `translate(${state.replace(',', 'px,')}px)`;
    }
  }

  /** Removes the layer from the page. */
  dispose(): void {
    this.#root.remove();
    this.#partsRoot.remove();
  }

  /**
   * Shows each part's dot where it's pinned and its button where `placeLabels` put it, and
   * keeps an open note beside its button; a part the model hides, or whose label has no
   * free spot, hides, its note with it.
   */
  #placeParts(
    parts: readonly ScreenPart[],
    placed: ReadonlyMap<string, Box>,
    width: number,
    height: number,
  ): void {
    for (const [part, label] of this.#parts) {
      const { dot, button, note } = label;
      const at = parts.find((screen) => screen.part === part);
      const box = placed.get(part);
      // A dot without its label would only puzzle: they show together.
      const dotAt = at && box && `translate(${Math.round(at.x)}px,${Math.round(at.y)}px)`;
      const boxAt = box && `translate(${Math.round(box.left)}px,${Math.round(box.top)}px)`;
      const shown = `${dotAt}|${boxAt}`;
      if (shown !== label.shown) {
        label.shown = shown;
        dot.style.visibility = dotAt ? 'visible' : 'hidden';
        if (dotAt) dot.style.transform = dotAt;
        button.style.visibility = boxAt ? 'visible' : 'hidden';
        if (boxAt) button.style.transform = boxAt;
      }
      if (!note.matches(':popover-open')) continue;
      note.style.visibility = box ? 'visible' : 'hidden';
      if (box) this.#placeNote(note, box, width, height);
    }
  }

  /**
   * Puts an open note under its label, or above it where there's no room below, inside the
   * view. The note is a popover, in the page's top layer: placed in the window's px.
   */
  #placeNote(note: HTMLElement, label: Box, width: number, height: number): void {
    const view = this.#partsRoot.getBoundingClientRect();
    const [w, h] = [note.offsetWidth, note.offsetHeight];
    const below = label.top + label.height + NOTE_GAP_PX;
    const top = below + h <= height - NOTE_GAP_PX ? below : label.top - NOTE_GAP_PX - h;
    const left = Math.min(Math.max(label.left, NOTE_GAP_PX), width - NOTE_GAP_PX - w);
    note.style.left = `${Math.round(view.left + Math.max(left, NOTE_GAP_PX))}px`;
    note.style.top = `${Math.round(view.top + Math.max(top, NOTE_GAP_PX))}px`;
  }

  /** A part label's width in px, measured once it can be. */
  #partWidth(part: string): number {
    const label = this.#parts.get(part);
    if (!label) return 0;
    if (label.width === 0) label.width = label.button.offsetWidth;
    return label.width;
  }

  /** A label's width in px, measured once it can be (the view may have been hidden). */
  #width(id: string): number {
    const label = this.#labels.get(id);
    if (!label) return 0;
    if (label.width === 0) label.width = label.element.offsetWidth;
    return label.width;
  }

  #create(id: string, kind: BodyKind) {
    const element = document.createElement('span');
    element.dataset.label = id;
    element.style.cssText = `position:absolute;left:0;top:0;line-height:${LABEL_HEIGHT}px;white-space:nowrap;visibility:hidden;color:var(${kind === 'spacecraft' ? '--color-craft' : '--color-text'})`;
    this.#root.append(element);
    const label = { element, kind, width: 0 };
    this.#labels.set(id, label);
    return label;
  }
}
