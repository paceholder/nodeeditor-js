/**
 * Decorations the scene layer draws itself, after the painter, at every detail level:
 * selection outlines here, the badge row in `node-badges.ts`. Keeping them out of painters
 * means a custom painter cannot lose them, and low detail cannot hide them.
 */
import type { PathGeometry, Rect } from "../../../core/index.js";
import { tracePath } from "../primitives/trace-path.js";
import type { DiagnosticBadge } from "../registries/painter-types.js";
import type { ThemeTokens } from "../theme/tokens.js";

const SELECTION_GAP_PX = 3;

/** Map the free-form `status` field to badges. Unknown statuses draw nothing. */
export function diagnosticsOf(status: string | undefined): DiagnosticBadge[] {
  if (status === "error" || status === "warning") return [{ severity: status }];
  return [];
}

/** Context transform: node-local space. */
export function drawNodeSelection(
  ctx: CanvasRenderingContext2D,
  bounds: Rect<"local">,
  theme: ThemeTokens,
  unit: number,
): void {
  const g = SELECTION_GAP_PX * unit;
  ctx.beginPath();
  ctx.roundRect(
    bounds.x - g,
    bounds.y - g,
    bounds.w + 2 * g,
    bounds.h + 2 * g,
    theme.nodeRadius + g,
  );
  ctx.lineWidth = theme.selectionWidth * unit;
  ctx.strokeStyle = theme.selectionColor;
  ctx.stroke();
}

/** Context transform: world space. */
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
