/**
 * The cue that a connection can be pulled off: while the pointer is in a grab zone, that
 * whole zone (the part next to the end that would come loose) is faded, and a grab point
 * sits on the path under the pointer. Fading keeps whatever the wire looks like, dashes
 * included, and the faded part does not change as the pointer moves within the zone. The
 * painter, the reconnect tool and the hover cursor take their facts from the same
 * `wireGrabAt`, so the cue, the cursor and the press agree. A small ring on the wire where
 * the faded zone ends marks the end of the solid part.
 */
import {
  type PathGeometry,
  type Point,
  pathPointAt,
} from "../../../../core/index.js";
import { resolveStyle } from "../../theme/resolve-style.js";
import type { InteractionPainter } from "../interaction-layer.js";
import type { ToolPreview } from "./preview-types.js";

/** What the cue shows: the path, where on it the pointer is, and the end that would move. */
export interface WireGrabCue {
  readonly path: PathGeometry;
  /** Connection ID and kind, which pick the wire's own colour. */
  readonly connection: string;
  readonly kind: string;
  readonly end: "from" | "to";
  /** Path parameter where the faded zone stops, 0 at the `from` end and 1 at the `to` end. */
  readonly until: number;
  readonly at: Point<"world">;
}

/** Radius of the grab point in CSS pixels. */
export const GRAB_POINT_RADIUS_PX = 4;

/** Interaction-layer order: above previews (10), below presence (100). */
export const WIRE_GRAB_ORDER = 20;

/** How far from its port the faded part starts, in CSS pixels, so the port stays clear. */
const PORT_CLEARANCE_PX = 9;

/** How much of the background is laid over the wire. */
const FADE = 0.65;

/** Samples along the whole path, to trace a part of it. */
const GRID = 96;

/** The ring's gap to the wire, in CSS pixels. */
const RING_GAP_PX = 1.5;

/**
 * A small ring on the wire where the faded zone ends, the end of the solid part, so the
 * wire reads as a port hanging in the air. Its size follows the line width, so it grows
 * and shrinks with the zoom; the grab point's size is the least it gets, so it shows on a
 * thin wire. It is always solid, whatever the wire's line style. A solid part shorter than
 * three ring radii has no ring.
 */
function paintRing(
  ctx: CanvasRenderingContext2D,
  cue: WireGrabCue,
  lineWidth: number,
  color: string,
  background: string,
  unit: number,
): void {
  const radius = Math.max(GRAB_POINT_RADIUS_PX * unit, 2 * lineWidth);
  const strokeWidth = Math.max(1.25 * unit, 0.75 * lineWidth);
  const at = pathPointAt(cue.path, cue.until);
  const far = pathPointAt(cue.path, cue.end === "from" ? 1 : 0);
  if (Math.hypot(far.x - at.x, far.y - at.y) < 3 * radius) return;
  ctx.setLineDash([]);
  ctx.fillStyle = background;
  ctx.beginPath();
  ctx.arc(
    at.x,
    at.y,
    radius + strokeWidth / 2 + RING_GAP_PX * unit,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.lineWidth = strokeWidth;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(at.x, at.y, radius, 0, Math.PI * 2);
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
      const unit = 1 / frame.viewport.zoom;
      const style = resolveStyle(frame.theme, {
        type: cue.kind,
        id: cue.connection,
      });
      const color = style.connectionColor;
      const fromPort = cue.end === "from";
      const port = pathPointAt(cue.path, fromPort ? 0 : 1);
      const clear = PORT_CLEARANCE_PX * unit;
      ctx.save();
      ctx.lineCap = "butt";
      ctx.lineJoin = "round";
      ctx.beginPath();
      let started = false;
      const place = (p: Point<"world">): void => {
        if (Math.hypot(p.x - port.x, p.y - port.y) < clear) return;
        if (started) ctx.lineTo(p.x, p.y);
        else ctx.moveTo(p.x, p.y);
        started = true;
      };
      for (let i = 0; i <= GRID; i++) {
        const t = fromPort ? i / GRID : 1 - i / GRID;
        if (fromPort ? t >= cue.until : t <= cue.until) break;
        place(pathPointAt(cue.path, t));
      }
      place(pathPointAt(cue.path, cue.until));
      ctx.globalAlpha = FADE;
      ctx.lineWidth = 6 * unit;
      ctx.strokeStyle = frame.theme.backgroundColor;
      ctx.stroke();
      ctx.globalAlpha = 1;
      // The grab point, ringed in the background colour so it stands out on the wire.
      ctx.fillStyle = frame.theme.backgroundColor;
      ctx.beginPath();
      ctx.arc(
        cue.at.x,
        cue.at.y,
        (GRAB_POINT_RADIUS_PX + 1.5) * unit,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(cue.at.x, cue.at.y, GRAB_POINT_RADIUS_PX * unit, 0, Math.PI * 2);
      ctx.fill();
      paintRing(
        ctx,
        cue,
        style.connectionWidth,
        color,
        frame.theme.backgroundColor,
        unit,
      );
      ctx.restore();
    },
  };
}
