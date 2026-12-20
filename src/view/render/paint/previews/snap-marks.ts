/**
 * Marks of a snapping move: a thin line between two ports a dragged node levels, and an outline in
 * the ports' own shape where a moved port lies on another node's port. Drawn after the ghosts, in
 * world space, with line widths kept constant on screen. Previews are never serialized or exported.
 */
import type { Point } from "../../../../core/index.js";
import { type PaintFrame, sizeUnit } from "../../primitives/frame.js";
import { tracePortShape } from "../../primitives/port-mark.js";
import type { ResolvedStyle } from "../../theme/resolve-style.js";
import { type PortReader, styleOfPort } from "./port-style.js";
import type { ToolPreview } from "./preview-types.js";

type MovePreview = Extract<ToolPreview, { kind: "move" }>;

/** From the port's edge to the outline, CSS pixels, so it frames the two ports. */
const OUTLINE_GAP_PX = 3;

/** How far the rounded corner of a square port reaches, for a half side of 1. */
const CORNER_REACH = (1 + Math.SQRT2) / 2;

type PortShapeStyle = Pick<ResolvedStyle, "portShape" | "portRadius">;

/** The shape of the larger of two ports at one point, large enough to hold both. */
function shapeAround(
  a: PortShapeStyle | undefined,
  b: PortShapeStyle | undefined,
): { readonly radius: number; readonly square: boolean } | undefined {
  if (!a || !b) return undefined;
  const radius = Math.max(a.portRadius, b.portRadius);
  const squares = [a, b].filter((s) => s.portShape === "square");
  // A square holds a circle no larger than itself; a circle has to clear the square's corners.
  if (squares.some((s) => s.portRadius === radius))
    return { radius, square: true };
  const corners = squares.map((s) => s.portRadius * CORNER_REACH);
  return { radius: Math.max(radius, ...corners), square: false };
}

export function paintSnapMarks(
  ctx: CanvasRenderingContext2D,
  reader: PortReader,
  frame: PaintFrame,
  preview: MovePreview,
): void {
  const guides = preview.guides ?? [];
  const snaps = preview.snaps ?? [];
  if (guides.length === 0 && snaps.length === 0) return;
  const px = 1 / frame.viewport.zoom;
  ctx.save();
  ctx.setLineDash([]);
  if (guides.length > 0) {
    ctx.strokeStyle = frame.theme.alignmentGuideColor;
    ctx.lineWidth = px;
    ctx.beginPath();
    for (const g of guides) {
      ctx.moveTo(g.from.x, g.from.y);
      ctx.lineTo(g.to.x, g.to.y);
    }
    ctx.stroke();
  }
  if (snaps.length > 0) {
    ctx.strokeStyle = frame.theme.selectionColor;
    ctx.lineWidth = frame.theme.selectionWidth * px;
    // Ports follow the zoom; the gap around them does not.
    const unit = sizeUnit(frame.theme, frame.viewport.zoom);
    for (const p of snaps) {
      const shape = shapeAround(
        styleOfPort(frame.theme, reader, p.moving),
        styleOfPort(frame.theme, reader, p.target),
      );
      if (!shape) continue;
      const radius = shape.radius * unit + OUTLINE_GAP_PX * px;
      tracePortShape(ctx, p as Point<"world">, radius, shape.square);
      ctx.stroke();
    }
  }
  ctx.restore();
}
