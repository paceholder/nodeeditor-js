/**
 * Library marks the scene layer draws itself, after the painter, at every detail level:
 * selection outlines and the error state of a painter that threw (the padlock is in
 * `node-padlock.ts`). Keeping them out of painters means a custom painter cannot lose them,
 * and low detail cannot hide them. What an app chooses to show is a decoration instead.
 */
import type { PathGeometry, Rect } from "../../../core/index.js";
import { tracePath } from "../primitives/trace-path.js";
import type { ThemeTokens } from "../theme/tokens.js";

/**
 * The selection of a node: its own outline in the selection colour, so the border and the
 * selection are one line. No blur: a shadow costs a blur pass per node, which a large
 * selection would pay on every repaint. Context transform: node-local space.
 */
export function drawNodeSelection(
  ctx: CanvasRenderingContext2D,
  bounds: Rect<"local">,
  theme: ThemeTokens,
  unit: number,
): void {
  ctx.beginPath();
  ctx.roundRect(bounds.x, bounds.y, bounds.w, bounds.h, theme.nodeRadius);
  ctx.lineWidth = theme.selectionWidth * unit;
  ctx.strokeStyle = theme.selectionColor;
  ctx.stroke();
}

/**
 * The selection of a connection: a wider line in the selection colour under the wire, so the
 * wire keeps its own colour, width and dash. Context transform: world space.
 */
export function drawConnectionSelection(
  ctx: CanvasRenderingContext2D,
  path: PathGeometry,
  theme: ThemeTokens,
  unit: number,
): void {
  ctx.beginPath();
  tracePath(ctx, path);
  ctx.lineWidth = (theme.connectionWidth + 2 * theme.selectionWidth) * unit;
  ctx.lineCap = "round";
  ctx.strokeStyle = theme.selectionColor;
  ctx.stroke();
}

/**
 * The error state of a node whose painter threw: a dashed outline of its body in the theme's
 * error colour, drawn in the painter's place. Context transform: node-local space.
 */
export function drawNodeFault(
  ctx: CanvasRenderingContext2D,
  bounds: Rect<"local">,
  theme: ThemeTokens,
  unit: number,
): void {
  ctx.beginPath();
  ctx.roundRect(bounds.x, bounds.y, bounds.w, bounds.h, theme.nodeRadius);
  ctx.setLineDash([4 * unit, 3 * unit]);
  ctx.lineWidth = 2 * unit;
  ctx.strokeStyle = theme.errorColor;
  ctx.stroke();
}

/**
 * The error state of a connection whose painter threw: its path dashed in the theme's error
 * colour. Context transform: world space.
 */
export function drawConnectionFault(
  ctx: CanvasRenderingContext2D,
  path: PathGeometry,
  theme: ThemeTokens,
  unit: number,
): void {
  ctx.beginPath();
  tracePath(ctx, path);
  ctx.setLineDash([6 * unit, 4 * unit]);
  ctx.lineWidth = theme.connectionWidth * unit;
  ctx.strokeStyle = theme.errorColor;
  ctx.stroke();
}
