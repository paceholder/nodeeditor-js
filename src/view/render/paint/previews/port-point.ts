/**
 * The point at the loose end of a wire: a port's shape and colours, never smaller than the
 * wire is wide. The grab cue draws it on a wire about to be pulled off, and the connect and
 * reconnect previews at the end being dragged, so a grabbed end looks the same from hover to
 * drop. Library mechanics, not a decoration. Context transform: world space.
 */
import type { Point } from "../../../../core/index.js";
import type { ResolvedStyle } from "../../theme/resolve-style.js";

export function paintPortPoint(
  ctx: CanvasRenderingContext2D,
  at: Point<"world">,
  style: Pick<
    ResolvedStyle,
    "portRadius" | "connectionWidth" | "portShape" | "portFill" | "portStroke"
  >,
  unit: number,
): void {
  const r = Math.max(style.portRadius, style.connectionWidth) * unit;
  ctx.setLineDash([]);
  ctx.beginPath();
  if (style.portShape === "square") ctx.rect(at.x - r, at.y - r, 2 * r, 2 * r);
  else ctx.arc(at.x, at.y, r, 0, Math.PI * 2);
  ctx.fillStyle = style.portFill;
  ctx.fill();
  ctx.lineWidth = unit;
  ctx.strokeStyle = style.portStroke;
  ctx.stroke();
}
