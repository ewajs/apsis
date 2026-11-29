/**
 * Places map labels so they don't overlap each other, the markers or fixed obstacles
 * (such as the scale rings' labels): each label tries the right of its marker, then
 * the left, above, below and the four diagonals, and hides if none is free; a label that
 * must show (the selection's) may cover markers and obstacles when nothing else is free.
 * Pure and greedy: labels earlier in the list win.
 */

/** A rectangle in map pixels. */
export type Box = { left: number; top: number; width: number; height: number };

/** A marker that needs a label, in map pixels. */
export type LabelRequest = {
  id: string;
  x: number;
  y: number;
  radius: number;
  width: number;
  height: number;
  /**
   * Shown whatever is in the way (the selection's): with no free spot, it may cover
   * markers and obstacles, as long as it stays in bounds and off the labels placed before it.
   */
  always?: boolean | undefined;
};

/** Gap between a marker's edge and its label, in px. */
export const LABEL_GAP = 4;

const overlaps = (a: Box, b: Box) =>
  a.left < b.left + b.width &&
  b.left < a.left + a.width &&
  a.top < b.top + b.height &&
  b.top < a.top + a.height;

const inside = (box: Box, bounds: Box) =>
  box.left >= bounds.left &&
  box.top >= bounds.top &&
  box.left + box.width <= bounds.left + bounds.width &&
  box.top + box.height <= bounds.top + bounds.height;

/**
 * Where each label goes, by id. A label missing from the result is hidden.
 * @param requests In order of importance: the first ones get the best spots.
 * @param bounds The visible area; labels stay inside it.
 * @param obstacles Areas no label may cover.
 */
export function placeLabels(
  requests: readonly LabelRequest[],
  bounds: Box,
  obstacles: readonly Box[] = [],
): Map<string, Box> {
  const blocked: Box[] = [...obstacles];
  const markers: Box[] = requests.map(({ x, y, radius }) => ({
    left: x - radius,
    top: y - radius,
    width: radius * 2,
    height: radius * 2,
  }));
  const placed = new Map<string, Box>();
  for (const { id, x, y, radius, width, height, always } of requests) {
    const reach = radius + LABEL_GAP;
    const candidates: Box[] = [
      { left: x + reach, top: y - height / 2, width, height },
      { left: x - reach - width, top: y - height / 2, width, height },
      { left: x - width / 2, top: y - reach - height, width, height },
      { left: x - width / 2, top: y + reach, width, height },
      { left: x + reach, top: y - reach - height, width, height },
      { left: x + reach, top: y + reach, width, height },
      { left: x - reach - width, top: y - reach - height, width, height },
      { left: x - reach - width, top: y + reach, width, height },
    ];
    const roomy = (box: Box) =>
      inside(box, bounds) && ![...placed.values()].some((other) => overlaps(box, other));
    const free =
      candidates.find(
        (box) =>
          roomy(box) &&
          !markers.some((marker) => overlaps(box, marker)) &&
          !blocked.some((obstacle) => overlaps(box, obstacle)),
      ) ?? (always ? candidates.find(roomy) : undefined);
    if (free) placed.set(id, free);
  }
  return placed;
}
