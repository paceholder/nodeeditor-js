/**
 * The cue that a connection can be pulled off: while the pointer is near a grab zone, a solid
 * point drawn like a port sits on the wire nearest the pointer, as if the end's port had been
 * dragged there, and the wire from there to the port is faded, right up to the port's edge
 * and over a selected wire's outline. Fading keeps whatever the wire looks like, dashes
 * included. The painter and the reconnect tool take their facts from the
 * same `wireGrabAt`, so the cue and the press agree.
 */

import {
  type PathGeometry,
  type Point,
  type PortId,
  pathPointAt,
} from "../../../../core/index.js";
import { sizeUnit } from "../../primitives/frame.js";
import { tracePortShape } from "../../primitives/port-mark.js";
import { resolveConnectionStyle } from "../../theme/resolve-style.js";
import type { InteractionPainter } from "../interaction-painters.js";
import { type PortReader, styleOfPort } from "../pair-outline.js";
import { paintPortPoint } from "./port-point.js";
import type { ToolPreview } from "./preview-types.js";

/** What the cue shows: the path, where on it the pointer is, and the end that would move. */
export interface WireGrabCue {
  readonly path: PathGeometry;
  /** Connection ID and kind, which pick the wire's own colour. */
  readonly connection: string;
  readonly kind: string;
  readonly end: "first" | "second";
  /** The port at that end: the point looks like it, and the fade stops at its edge. */
  readonly port: PortId;
  /** The point of the path nearest the pointer, where the grab point sits. */
  readonly at: Point<"world">;
  /** Its path parameter, 0 at the first end and 1 at the second end. */
  readonly t: number;
}

/** Interaction-layer order: above previews (10), below presence (100). */
export const WIRE_GRAB_ORDER = 20;

/** How much of the background is laid over the wire. */
const FADE = 0.65;

/** Least width of the fading stroke in CSS pixels, and its margin past a selected wire. */
const FADE_WIDTH_PX = 6;
const FADE_MARGIN = 1;

/** Samples along the whole path, to trace a part of it. */
const GRID = 96;

/**
 * The part of the path from the port's edge to the grab point. It starts exactly `clear` from
 * the port, between two samples, so no unfaded stub is left beside the port.
 */
function traceLoose(
  ctx: CanvasRenderingContext2D,
  cue: WireGrabCue,
  clear: number,
): void {
  const atFirst = cue.end === "first";
  const port = pathPointAt(cue.path, atFirst ? 0 : 1);
  const points: { readonly x: number; readonly y: number }[] = [];
  for (let i = 0; i <= GRID; i++) {
    const t = atFirst ? i / GRID : 1 - i / GRID;
    if (atFirst ? t >= cue.t : t <= cue.t) break;
    points.push(pathPointAt(cue.path, t));
  }
  points.push(cue.at);
  const away = (p: { readonly x: number; readonly y: number }) =>
    Math.hypot(p.x - port.x, p.y - port.y);
  const first = points.findIndex((p) => away(p) >= clear);
  const outside = points[first];
  if (!outside) return;
  const inside = points[first - 1] ?? outside;
  const gained = away(outside) - away(inside);
  const f = gained > 0 ? (clear - away(inside)) / gained : 1;
  ctx.moveTo(
    inside.x + (outside.x - inside.x) * f,
    inside.y + (outside.y - inside.y) * f,
  );
  for (const p of points.slice(first)) ctx.lineTo(p.x, p.y);
}

export interface WireGrabSource {
  /** The cue to draw now; undefined: none (tool off, pointer not over a pullable wire). */
  readonly cue: () => WireGrabCue | undefined;
  readonly preview: () => ToolPreview | null;
  readonly reader: () => PortReader;
}

export function createWireGrabPainter(
  source: WireGrabSource,
): InteractionPainter {
  return {
    order: WIRE_GRAB_ORDER,
    paint(ctx, frame) {
      // A gesture draws its own wire; the cue is only for hovering.
      if (source.preview()) return;
      const cue = source.cue();
      if (!cue) return;
      const pixel = 1 / frame.viewport.zoom;
      // The unit ports and wires are sized in, as the scene paints them.
      const unit = sizeUnit(frame.theme, frame.viewport.zoom);
      const { connectionWidth } = resolveConnectionStyle(frame.theme, {
        kind: cue.kind,
        id: cue.connection,
      });
      const portStyle = styleOfPort(frame.theme, source.reader(), cue.port);
      if (!portStyle) return;
      ctx.save();
      // The fade reaches the port's edge but not into it: everything but the port's shape.
      const port = pathPointAt(cue.path, cue.end === "first" ? 0 : 1);
      const portR = portStyle.portRadius * unit;
      tracePortShape(ctx, port, portR, portStyle.portShape === "square");
      ctx.rect(port.x - 1e6, port.y - 1e6, 2e6, 2e6);
      ctx.clip("evenodd");
      ctx.lineCap = "butt";
      ctx.lineJoin = "round";
      ctx.beginPath();
      traceLoose(ctx, cue, portR / 2);
      ctx.globalAlpha = FADE;
      // Wide enough for a selected wire's outline on both sides.
      ctx.lineWidth = Math.max(
        FADE_WIDTH_PX * pixel,
        (connectionWidth + 2 * frame.theme.selectionWidth + FADE_MARGIN) * unit,
      );
      ctx.strokeStyle = frame.theme.backgroundColor;
      ctx.stroke();
      ctx.globalAlpha = 1;
      paintPortPoint(ctx, cue.at, { ...portStyle, connectionWidth }, unit);
      ctx.restore();
    },
  };
}
