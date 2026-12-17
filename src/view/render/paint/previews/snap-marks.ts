/**
 * Marks of a snapping move: a thin line between two ports a dragged node levels. Drawn after
 * the ghosts, in world space, with widths kept constant on screen. Previews are never serialized or exported.
 */
import type { PaintFrame } from "../../primitives/frame.js";
import type { ToolPreview } from "./preview-types.js";

type MovePreview = Extract<ToolPreview, { kind: "move" }>;

export function paintSnapMarks(
  ctx: CanvasRenderingContext2D,
  frame: PaintFrame,
  preview: MovePreview,
): void {
  const guides = preview.guides ?? [];
  if (guides.length === 0) return;
  const unit = 1 / frame.viewport.zoom;
  ctx.save();
  ctx.setLineDash([]);
  ctx.strokeStyle = frame.theme.alignmentGuideColor;
  ctx.lineWidth = unit;
  ctx.beginPath();
  for (const g of guides) {
    ctx.moveTo(g.from.x, g.from.y);
    ctx.lineTo(g.to.x, g.to.y);
  }
  ctx.stroke();
  ctx.restore();
}
