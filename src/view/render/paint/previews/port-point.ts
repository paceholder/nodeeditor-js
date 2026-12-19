/**
 * The point at the loose end of a wire: a port's shape and colours, never smaller than the
 * wire is wide. The grab cue draws it on a wire about to be pulled off, and the connect and
 * reconnect previews at the end being dragged, so a grabbed end looks the same from hover to
 * drop. Library mechanics, not a decoration. Context transform: world space.
 */
import type { Point } from "../../../../core/index.js";
import {
  type PortMarkStyle,
  paintPortMark,
} from "../../primitives/port-mark.js";
import type { ResolvedStyle } from "../../theme/resolve-style.js";

export function paintPortPoint(
  ctx: CanvasRenderingContext2D,
  at: Point<"world">,
  style: PortMarkStyle & Pick<ResolvedStyle, "connectionWidth">,
  unit: number,
): void {
  // A loose end carries a wire, so it looks like a connected port.
  const r = Math.max(style.portRadius, style.connectionWidth) * unit;
  paintPortMark(ctx, at, style, r, unit, true);
}
