/**
 * Endpoint grips: the handle at each end of a selected connection that starts a
 * reconnect. A grip sits on its port's anchor; its capture radius is in CSS pixels, so it
 * is the same size on screen at every zoom. The painter, the reconnect tool and the hover
 * cursor share this geometry, so the drawing, the cursor and the press agree.
 */
import type {
  ConnectionId,
  ConnectionRecord,
  GeometryScene,
  Point,
} from "../../../../core/index.js";
import type { InteractionPainter } from "../interaction-layer.js";
import type { ToolPreview } from "./preview-types.js";

export interface EndpointGrip {
  readonly end: "from" | "to";
  readonly at: Point<"world">;
}

/** The grips of the one selected connection, with the capture radius they answer to. */
export interface EndpointGrips {
  readonly connection: ConnectionId;
  readonly grips: readonly EndpointGrip[];
  readonly radiusPx: number;
}

/** Drawn grip radius in CSS pixels; smaller than the capture radius it answers to. */
export const GRIP_DRAW_RADIUS_PX = 5;

/** Interaction-layer order: with the resize handle, above previews (10), below presence (100). */
export const ENDPOINT_GRIP_ORDER = 20;

/** The grip at each end whose port has an anchor, `from` first. */
export function endpointGrips(
  scene: Pick<GeometryScene, "node">,
  record: ConnectionRecord,
): EndpointGrip[] {
  const grips: EndpointGrip[] = [];
  for (const end of ["from", "to"] as const) {
    const endpoint = record[end];
    const anchor = scene
      .node(endpoint.node)
      ?.anchors.find((a) => a.portId === endpoint.port);
    if (anchor) grips.push({ end, at: anchor.position });
  }
  return grips;
}

/**
 * The end whose grip is within `radiusPx` CSS pixels of `world` at `zoom`, the nearest
 * when both are (a connection that starts and ends on neighbouring ports).
 */
export function gripEndAt(
  found: EndpointGrips,
  world: Point<"world">,
  zoom: number,
): "from" | "to" | undefined {
  let best: { end: "from" | "to"; d: number } | undefined;
  for (const g of found.grips) {
    const d = Math.hypot(g.at.x - world.x, g.at.y - world.y) * zoom;
    if (d <= found.radiusPx && (!best || d < best.d)) best = { end: g.end, d };
  }
  return best?.end;
}

export interface EndpointGripSource {
  /** The grips to draw now; undefined: none (tool off, no single selected connection). */
  readonly grips: () => EndpointGrips | undefined;
  readonly preview: () => ToolPreview | null;
}

export function createEndpointGripPainter(
  source: EndpointGripSource,
): InteractionPainter {
  return {
    order: ENDPOINT_GRIP_ORDER,
    paint(ctx, frame) {
      // A reconnect in progress draws its own detached end; any other gesture hides the grips.
      if (source.preview()) return;
      const found = source.grips();
      if (!found) return;
      const unit = 1 / frame.viewport.zoom;
      ctx.lineWidth = 1.5 * unit;
      ctx.strokeStyle = frame.theme.selection;
      ctx.fillStyle = frame.theme.background;
      for (const g of found.grips) {
        ctx.beginPath();
        ctx.arc(g.at.x, g.at.y, GRIP_DRAW_RADIUS_PX * unit, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    },
  };
}
