/** The outline around two ports at one point: the shape of the larger one, around both. */
import type { GraphReader, Point, PortId } from "../../../core/index.js";
import { tracePortShape } from "../primitives/port-mark.js";
import {
  type ResolvedStyle,
  resolvePortStyle,
} from "../theme/resolve-style.js";
import type { ThemeTokens } from "../theme/tokens.js";

export type PortReader = Pick<GraphReader, "getPort" | "getNode">;

/** The style of one port by its ID. Undefined once the port is gone. */
export function styleOfPort(
  theme: ThemeTokens,
  reader: PortReader,
  id: PortId,
): ResolvedStyle | undefined {
  const port = reader.getPort(id);
  return port && resolvePortStyle(theme, port, reader.getNode(port.node));
}

export interface PairShape {
  /** In theme units, as `portRadius`. */
  readonly radius: number;
  readonly square: boolean;
}

/** How far the rounded corner of a square port reaches, for a half side of 1. */
const CORNER_REACH = (1 + Math.SQRT2) / 2;

/** The smallest circle or square that holds both ports. Undefined once one of them is gone. */
export function shapeOfPair(
  theme: ThemeTokens,
  reader: PortReader,
  pair: { readonly a: PortId; readonly b: PortId },
): PairShape | undefined {
  const a = styleOfPort(theme, reader, pair.a);
  const b = styleOfPort(theme, reader, pair.b);
  if (!a || !b) return undefined;
  const radius = Math.max(a.portRadius, b.portRadius);
  const squares = [a, b].filter((s) => s.portShape === "square");
  // A square holds a circle no larger than itself; a circle has to clear the square's corners.
  if (squares.some((s) => s.portRadius === radius))
    return { radius, square: true };
  const corners = squares.map((s) => s.portRadius * CORNER_REACH);
  return { radius: Math.max(radius, ...corners), square: false };
}

/** Strokes the first `share` (0 to 1) of the outline, clockwise from the top. */
export function strokeShare(
  ctx: CanvasRenderingContext2D,
  at: Point<"world">,
  radius: number,
  square: boolean,
  share: number,
): void {
  if (share <= 0) return;
  if (share < 1 && !square) {
    const top = -Math.PI / 2;
    ctx.beginPath();
    ctx.arc(at.x, at.y, radius, top, top + Math.PI * 2 * share);
    ctx.stroke();
    return;
  }
  tracePortShape(ctx, at, radius, square);
  if (share >= 1) {
    ctx.stroke();
    return;
  }
  // One dash as long as the share. The outline starts after its top left corner, which has half
  // the radius, so the middle of the top side is half a radius further on.
  const length = (4 + Math.PI) * radius;
  ctx.save();
  ctx.setLineDash([share * length, (1 - share) * length]);
  ctx.lineDashOffset = -radius / 2;
  ctx.stroke();
  ctx.restore();
}
