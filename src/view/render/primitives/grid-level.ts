/**
 * The level rule of the background grid, shared by every pattern. The grid keeps a steady
 * on-screen density at any zoom, in both directions. Levels are the base spacing times
 * `gridMajorEvery` to any whole power (… 0.8 → 4 → 20 → 100 → 500 world units …), and the drawn
 * level is the finest whose gap on screen is at least the minimum. Zooming out, every n-th
 * position stays and becomes a position of the next coarser level; zooming in, a finer level
 * appears between the positions. The minor positions of each level fade in as they open up, so
 * a switch has no visible jump.
 */

/** Closest allowed gap between drawn grid positions, in CSS pixels. */
const MIN_LINE_GAP_PX = 8;
/**
 * Bound on the number of levels above or below the base spacing, for absurd zooms. Past it,
 * zooming out draws no grid and zooming in keeps the finest level, sparser.
 */
const MAX_LEVELS = 12;

export interface GridLevel {
  /** World units between minor positions at this zoom. */
  readonly minorStep: number;
  /** Every n-th minor position is a major one (the theme's `gridMajorEvery`). */
  readonly majorEvery: number;
  /** Opacity of minor lines and marks, 0..1: 0 at the minimum gap, 1 from twice that. */
  readonly minorAlpha: number;
}

/**
 * The grid level for a zoom: the smallest `step * every^k`, `k` any whole number, whose
 * on-screen gap is at least the minimum (`every` below 2 steps by 2). Returns `undefined` when
 * the grid cannot be drawn.
 */
export function gridLevel(
  step: number,
  every: number,
  zoom: number,
): GridLevel | undefined {
  if (!(step > 0) || !Number.isFinite(step)) return undefined;
  if (!(zoom > 0) || !Number.isFinite(zoom)) return undefined;
  const majorEvery = Math.max(1, Math.round(every));
  const n = Math.max(2, majorEvery);
  let minorStep = step;
  // Zoomed in: go down while the finer level is still far enough apart.
  for (let k = 0; k < MAX_LEVELS; k++) {
    if ((minorStep / n) * zoom < MIN_LINE_GAP_PX) break;
    minorStep /= n;
  }
  // Zoomed out: go up until the level is far enough apart.
  for (let k = 0; minorStep * zoom < MIN_LINE_GAP_PX; k++) {
    if (k >= MAX_LEVELS) return undefined;
    minorStep *= n;
  }
  const gapPx = minorStep * zoom;
  const minorAlpha = Math.min(1, (gapPx - MIN_LINE_GAP_PX) / MIN_LINE_GAP_PX);
  return { minorStep, majorEvery, minorAlpha };
}

/** Whether grid index `i` is a major position for a level that has a major every `every`. */
export function isMajorIndex(i: number, every: number): boolean {
  return i % every === 0;
}

/**
 * The grid indexes whose positions (`index * step` world units) cover the world interval from
 * `start` over `length`: from the last position at or before its start to the first at or
 * after its end, so a line or mark at the edge is not cut off. `undefined` when an index is
 * too large to count exactly (a view panned absurdly far), so the grid is not drawn there.
 */
export function indexRange(
  start: number,
  length: number,
  step: number,
): { readonly first: number; readonly last: number } | undefined {
  const first = Math.floor(start / step);
  const last = Math.ceil((start + length) / step);
  if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last)) {
    return undefined;
  }
  return { first, last };
}

/** The centre of the device pixel that holds a CSS coordinate, in device pixels (`k + 0.5`). */
export function devicePixelCentre(css: number, dpr: number): number {
  return Math.round(css * dpr - 0.5) + 0.5;
}

/**
 * A coordinate in CSS pixels whose device coordinate is the centre of a device pixel,
 * so a one-device-pixel line stays crisp at fractional ratios (1.25, 1.5).
 */
export function onDevicePixel(css: number, dpr: number): number {
  return devicePixelCentre(css, dpr) / dpr;
}
