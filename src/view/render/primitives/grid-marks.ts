/**
 * Dots and crosses: the grid drawn as one mark at each grid point instead of lines. A point is
 * major where both of its grid indexes are major, the point where two major lines would cross.
 * `dots` draws a small square at minor points and a larger one at major points; `crosses` draws
 * the same small square at minor points and a cross at major points. All marks take the theme's
 * `gridMarkColor`. The level and the fade come from `gridLevel`, as for the lines. Marks are drawn
 * in device pixels: a square of whole device pixels, or two lines one device pixel wide, centred
 * on a device pixel centre, so no mark is antialiased and the marks look alike everywhere and do
 * not shimmer during a pan. Each level is one path and one fill (squares) or one stroke (crosses).
 */

import type { PaintFrame } from "./frame.js";
import {
  devicePixelCentre,
  type GridLevel,
  indexRange,
  isMajorIndex,
} from "./grid-level.js";

export type GridMarkShape = "dots" | "crosses";

/** One kind of mark: a filled square of a side, or a cross with arms of a length, in CSS pixels. */
interface MarkStyle {
  readonly kind: "square" | "cross";
  readonly px: number;
}

/**
 * The marks of each pattern at minor and major points. `crosses` is the dots pattern's minor dot
 * with a cross at every major point.
 */
const MARKS: Readonly<
  Record<
    GridMarkShape,
    { readonly minor: MarkStyle; readonly major: MarkStyle }
  >
> = {
  dots: { minor: { kind: "square", px: 1 }, major: { kind: "square", px: 2 } },
  crosses: {
    minor: { kind: "square", px: 1 },
    major: { kind: "cross", px: 4 },
  },
};

/** A length in CSS pixels as a whole number of device pixels, at least one. */
function devicePixels(px: number, dpr: number): number {
  return Math.max(1, Math.round(px * dpr));
}

/**
 * Add one mark centred on the device pixel centre (`x`, `y`). A square of side `size` starts on
 * a pixel edge (an even side extends one pixel more to the right and down); a cross has arms of
 * `size` pixels plus the half pixel to the edge.
 */
function addMark(
  ctx: CanvasRenderingContext2D,
  kind: MarkStyle["kind"],
  x: number,
  y: number,
  size: number,
): void {
  switch (kind) {
    case "square": {
      ctx.rect(Math.round(x - size / 2), Math.round(y - size / 2), size, size);
      return;
    }
    case "cross": {
      const arm = size + 0.5;
      ctx.moveTo(x - arm, y);
      ctx.lineTo(x + arm, y);
      ctx.moveTo(x, y - arm);
      ctx.lineTo(x, y + arm);
      return;
    }
  }
}

/**
 * Paint the marks of one grid level over the visible world, after the caller has filled the
 * background. It leaves the matrix at device pixels.
 */
export function paintGridMarks(
  ctx: CanvasRenderingContext2D,
  frame: PaintFrame,
  level: GridLevel,
  shape: GridMarkShape,
): void {
  const { theme, viewport, dpr, visibleWorld: world } = frame;
  const { minorStep: step, majorEvery: every, minorAlpha } = level;
  const xs = indexRange(world.x, world.w, step);
  const ys = indexRange(world.y, world.h, step);
  if (!xs || !ys) return;
  // A grid index to the centre of its device pixel.
  const at = (i: number, pan: number) =>
    devicePixelCentre(i * step * viewport.zoom + pan, dpr);
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  for (const major of [false, true]) {
    if (!major && minorAlpha <= 0) continue;
    const style = major ? MARKS[shape].major : MARKS[shape].minor;
    const size = devicePixels(style.px, dpr);
    ctx.globalAlpha = major ? 1 : minorAlpha;
    ctx.beginPath();
    for (let j = ys.first; j <= ys.last; j++) {
      const majorRow = isMajorIndex(j, every);
      // A row with no major index has only minor marks.
      if (major && !majorRow) continue;
      const y = at(j, viewport.panY);
      for (let i = xs.first; i <= xs.last; i++) {
        if ((majorRow && isMajorIndex(i, every)) === major) {
          addMark(ctx, style.kind, at(i, viewport.panX), y, size);
        }
      }
    }
    if (style.kind === "square") {
      ctx.fillStyle = theme.gridMarkColor;
      ctx.fill();
    } else {
      ctx.strokeStyle = theme.gridMarkColor;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}
