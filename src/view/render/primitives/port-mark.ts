/**
 * The built-in port mark, shared by the port glyph preset, the fallback glyph and the point at
 * a wire's loose end, in one colour (`portFill`, by default the node's border colour). A
 * connected port is a solid disc of it; a free port is a ring of it around the node's fill. Both
 * have the same outer edge: the ring is traced half its width inside, so size never says
 * "connected".
 * Context transform: world space.
 */
import type { Point, Space } from "../../../core/index.js";
import type { ResolvedStyle } from "../theme/resolve-style.js";

/** Width of a free port's ring, in line units. */
const FREE_RING_WIDTH = 1.5;

export type PortMarkStyle = Pick<
  ResolvedStyle,
  "portRadius" | "portShape" | "portFill" | "nodeStroke" | "nodeFill"
>;

/**
 * Starts a path of the port's shape, radius `r` (half the side of a square) at `at`, in the
 * space the context is set to. A square's
 * corners are rounded by half of `r`, so the mark, the fade over it and an outline around it are
 * the same shape at every size.
 */
export function tracePortShape<S extends Space>(
  ctx: CanvasRenderingContext2D,
  at: Point<S>,
  r: number,
  square: boolean,
): void {
  ctx.beginPath();
  if (square) ctx.roundRect(at.x - r, at.y - r, 2 * r, 2 * r, r / 2);
  else ctx.arc(at.x, at.y, r, 0, Math.PI * 2);
}

/** How much the port under the pointer grows. */
export const HOVER_SCALE = 1.4;

/** Draws a port of outer radius `radius` (world units) at `at`, filled or as a ring. */
export function paintPortMark(
  ctx: CanvasRenderingContext2D,
  at: Point<"world">,
  style: PortMarkStyle,
  radius: number,
  unit: number,
  connected: boolean,
): void {
  const square = style.portShape === "square";
  ctx.setLineDash([]);
  const color = style.portFill;
  if (connected) {
    // One solid disc of the port's colour, nothing around it.
    tracePortShape(ctx, at, radius, square);
    ctx.fillStyle = color;
    ctx.fill();
    return;
  }
  const w = FREE_RING_WIDTH * unit;
  tracePortShape(ctx, at, Math.max(0, radius - w / 2), square);
  ctx.fillStyle = style.nodeFill;
  ctx.fill();
  ctx.lineWidth = w;
  ctx.strokeStyle = color;
  ctx.stroke();
}
