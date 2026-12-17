/**
 * The cue that a connection can be pulled off: while the pointer is near a grab zone, a solid
 * point drawn like a port sits on the wire nearest the pointer, as if the end's port had been
 * dragged there, and the wire from there to the port is faded. Fading keeps whatever the wire
 * looks like, dashes included. The painter and the reconnect tool take their facts from the
 * same `wireGrabAt`, so the cue and the press agree.
 */
import {
  type PathGeometry,
  type Point,
  pathPointAt,
} from "../../../../core/index.js";
import { type ResolvedStyle, resolveStyle } from "../../theme/resolve-style.js";
import type { InteractionPainter } from "../interaction-layer.js";
import type { ToolPreview } from "./preview-types.js";

/** What the cue shows: the path, where on it the pointer is, and the end that would move. */
export interface WireGrabCue {
  readonly path: PathGeometry;
  /** Connection ID and kind, which pick the wire's own colour. */
  readonly connection: string;
  readonly kind: string;
  readonly end: "first" | "second";
  /** The point of the path nearest the pointer, where the grab point sits. */
  readonly at: Point<"world">;
  /** Its path parameter, 0 at the first end and 1 at the second end. */
  readonly t: number;
}

/** Interaction-layer order: above previews (10), below presence (100). */
export const WIRE_GRAB_ORDER = 20;

/** How much of the background is laid over the wire. */
const FADE = 0.65;

/** Width of the fading stroke in CSS pixels, and its margin over a wider wire. */
const FADE_WIDTH_PX = 6;
const FADE_MARGIN = 2;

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

/** The grab point: a port's shape and colours, never smaller than the wire is wide. */
function paintPoint(
  ctx: CanvasRenderingContext2D,
  at: Point<"world">,
  style: ResolvedStyle,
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

export interface WireGrabSource {
  /** The cue to draw now; undefined: none (tool off, pointer not over a pullable wire). */
  readonly cue: () => WireGrabCue | undefined;
  readonly preview: () => ToolPreview | null;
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
      const unit = frame.theme.screenSpaceLines ? pixel : 1;
      const style = resolveStyle(frame.theme, {
        type: cue.kind,
        id: cue.connection,
      });
      ctx.save();
      ctx.lineCap = "butt";
      ctx.lineJoin = "round";
      ctx.beginPath();
      // Up to the outline of the port's glyph, which lies under this layer.
      traceLoose(ctx, cue, (style.portRadius + 0.5) * unit);
      ctx.globalAlpha = FADE;
      ctx.lineWidth = Math.max(
        FADE_WIDTH_PX * pixel,
        (style.connectionWidth + FADE_MARGIN) * unit,
      );
      ctx.strokeStyle = frame.theme.backgroundColor;
      ctx.stroke();
      ctx.globalAlpha = 1;
      paintPoint(ctx, cue.at, style, unit);
      ctx.restore();
    },
  };
}
