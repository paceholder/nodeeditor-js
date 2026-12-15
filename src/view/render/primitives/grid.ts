/**
 * Background layer: fill plus a world-aligned grid in the theme's `gridPattern`: lines, dots,
 * crosses or none. The grid moves with pan and zoom and keeps a steady on-screen density by the
 * level rule in `grid-level.ts`, the same for every pattern.
 */

import type { BackgroundPainter } from "../registries/painter-types.js";
import { type PaintFrame, setMatrix } from "./frame.js";
import {
  type GridLevel,
  gridLevel,
  indexRange,
  isMajorIndex,
  onDevicePixel,
} from "./grid-level.js";
import { paintGridMarks } from "./grid-marks.js";

/** Grid lines across the whole layer, minor then major, each a single path. */
function paintGridLines(
  ctx: CanvasRenderingContext2D,
  frame: PaintFrame,
  level: GridLevel,
): void {
  const { theme, viewport, width, height, dpr } = frame;
  const { minorStep, majorEvery: every, minorAlpha } = level;
  const xs = indexRange(frame.visibleWorld.x, frame.visibleWorld.w, minorStep);
  const ys = indexRange(frame.visibleWorld.y, frame.visibleWorld.h, minorStep);
  if (!xs || !ys) return;

  ctx.lineWidth = 1 / dpr; // one device pixel
  for (const major of [false, true]) {
    if (!major && minorAlpha <= 0) continue;
    ctx.globalAlpha = major ? 1 : minorAlpha;
    ctx.strokeStyle = major ? theme.gridMajorColor : theme.gridMinorColor;
    ctx.beginPath();
    for (let i = xs.first; i <= xs.last; i++) {
      if (isMajorIndex(i, every) !== major) continue;
      const x = onDevicePixel(
        i * minorStep * viewport.zoom + viewport.panX,
        dpr,
      );
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let j = ys.first; j <= ys.last; j++) {
      if (isMajorIndex(j, every) !== major) continue;
      const y = onDevicePixel(
        j * minorStep * viewport.zoom + viewport.panY,
        dpr,
      );
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

export const paintGrid: BackgroundPainter = (ctx, frame) => {
  const { theme, width, height } = frame;
  setMatrix(ctx, frame.viewportToDevice);
  ctx.fillStyle = theme.backgroundColor;
  ctx.fillRect(0, 0, width, height);

  const pattern = theme.gridPattern;
  if (pattern === "none") return;
  const level = gridLevel(
    theme.gridSpacing,
    theme.gridMajorEvery,
    frame.viewport.zoom,
  );
  if (!level) return;
  switch (pattern) {
    case "lines":
      paintGridLines(ctx, frame, level);
      return;
    case "dots":
    case "crosses":
      paintGridMarks(ctx, frame, level, pattern);
      return;
  }
};
