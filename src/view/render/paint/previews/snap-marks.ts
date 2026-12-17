/**
 * Marks of a snapping move: a thin line between two ports a dragged node levels, and a ring at a
 * point where a moved port lies on another node's port. Drawn after the ghosts, in world space,
 * with widths kept constant on screen. Previews are never serialized or exported.
 */
import type { PaintFrame } from "../../primitives/frame.js";
import type { ToolPreview } from "./preview-types.js";

type MovePreview = Extract<ToolPreview, { kind: "move" }>;

/** The ring is a little larger than the port circle, so it frames the two ports. */
const RING_GROWTH_PX = 3;

export function paintSnapMarks(
  ctx: CanvasRenderingContext2D,
  frame: PaintFrame,
  preview: MovePreview,
): void {
  const guides = preview.guides ?? [];
  const snaps = preview.snaps ?? [];
  if (guides.length === 0 && snaps.length === 0) return;
  const unit = 1 / frame.viewport.zoom;
  ctx.save();
  ctx.setLineDash([]);
  if (guides.length > 0) {
    ctx.strokeStyle = frame.theme.alignmentGuideColor;
    ctx.lineWidth = unit;
    ctx.beginPath();
    for (const g of guides) {
      ctx.moveTo(g.from.x, g.from.y);
      ctx.lineTo(g.to.x, g.to.y);
    }
    ctx.stroke();
  }
  if (snaps.length > 0) {
    ctx.strokeStyle = frame.theme.selectionColor;
    ctx.lineWidth = frame.theme.selectionWidth * unit;
    ctx.beginPath();
    const radius = (frame.theme.portRadius + RING_GROWTH_PX) * unit;
    for (const p of snaps) {
      ctx.moveTo(p.x + radius, p.y);
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    }
    ctx.stroke();
  }
  ctx.restore();
}
