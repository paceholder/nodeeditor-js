/**
 * The ports near the pointer while a wire is dragged, so the ones worth aiming at show from
 * afar: every port within `NEARBY_RADIUS_PX` screen pixels of the pointer, at most the nearest
 * `NEARBY_MAX`, each judged by the local rules. One rectangle query of the scene's spatial index
 * per move, so the cost does not grow with the graph; the tool context caches each pair's
 * evaluation until the model changes, and the backend is never asked about these ports.
 */
import type { Endpoint, Point } from "../../../core/index.js";
import type { Evaluate } from "./connect-candidates.js";
import type { NearbyPort, ToolContext } from "./tool-types.js";

/** How far from the pointer ports answer, in screen pixels. */
export const NEARBY_RADIUS_PX = 80;
/** At most this many of the nearest ports answer. */
export const NEARBY_MAX = 32;

const NONE: readonly NearbyPort[] = Object.freeze([]);

export function nearbyPorts(
  source: Endpoint,
  at: Point<"world">,
  ctx: ToolContext,
  evaluate: Evaluate,
): readonly NearbyPort[] {
  // Ports are not drawn below this zoom, so nothing can be marked.
  if (!ctx.portsVisible) return NONE;
  const r = NEARBY_RADIUS_PX / ctx.zoom;
  const items = ctx.scene.queryRect({
    x: at.x - r,
    y: at.y - r,
    w: 2 * r,
    h: 2 * r,
  });
  const found: { endpoint: Endpoint; distancePx: number }[] = [];
  for (const item of items) {
    if (item.kind !== "node") continue;
    const entry = ctx.scene.node(item.id);
    if (!entry) continue;
    for (const a of entry.anchors) {
      if (a.portId === source.port && entry.id === source.node) continue;
      const d = Math.hypot(a.position.x - at.x, a.position.y - at.y) * ctx.zoom;
      if (d > NEARBY_RADIUS_PX) continue;
      if (ctx.scene.portCovered(entry.id, a.position)) continue;
      found.push({
        endpoint: { node: entry.id, port: a.portId },
        distancePx: d,
      });
    }
  }
  // Nearest first; equal distances in port ID order, never in query order.
  found.sort(
    (a, b) =>
      a.distancePx - b.distancePx ||
      (a.endpoint.port < b.endpoint.port
        ? -1
        : a.endpoint.port > b.endpoint.port
          ? 1
          : 0),
  );
  return found.slice(0, NEARBY_MAX).map((p) => {
    const state = evaluate(p.endpoint).state;
    return {
      ...p,
      passes:
        state === "compatible" || state === "choice" || state === "pending",
    };
  });
}
