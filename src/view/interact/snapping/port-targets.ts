/** Moved and target ports read from the scene for the port finder. */
import type { GeometryScene, NodeId, Rect } from "../../../core/index.js";
import type { SnapPort } from "./port-candidates.js";

/** The part of the scene the finder reads. */
export type PortScene = Pick<
  GeometryScene,
  "queryRect" | "node" | "portCovered"
>;

/** The world ports of the given nodes, shifted by `offset`. Unknown nodes give none. */
export function portsOf(
  scene: PortScene,
  nodes: readonly NodeId[],
  offset: { readonly x: number; readonly y: number },
): SnapPort[] {
  const out: SnapPort[] = [];
  for (const id of nodes) {
    const entry = scene.node(id);
    if (!entry) continue;
    for (const a of entry.anchors) {
      out.push({
        port: a.portId,
        position: { x: a.position.x + offset.x, y: a.position.y + offset.y },
        normal: { x: a.normal.x, y: a.normal.y },
        orientation: a.orientation,
      });
    }
  }
  return out;
}

/** The displayed bounds of the given nodes together, shifted by `offset`; undefined if none. */
export function boundsOf(
  scene: PortScene,
  nodes: readonly NodeId[],
  offset: { readonly x: number; readonly y: number },
): Rect<"world"> | undefined {
  let left = Number.POSITIVE_INFINITY;
  let top = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  for (const id of nodes) {
    const b = scene.node(id)?.bodyBounds;
    if (!b) continue;
    left = Math.min(left, b.x + offset.x);
    top = Math.min(top, b.y + offset.y);
    right = Math.max(right, b.x + b.w + offset.x);
    bottom = Math.max(bottom, b.y + b.h + offset.y);
  }
  if (!(left <= right)) return undefined;
  return { x: left, y: top, w: right - left, h: bottom - top } as Rect<"world">;
}

/** `bounds` grown on every side by `reachFactor` times its larger side, plus `margin`. */
export function reachRect(
  bounds: Rect<"world">,
  reachFactor: number,
  margin = 0,
): Rect<"world"> {
  const reach = reachFactor * Math.max(bounds.w, bounds.h) + margin;
  return {
    x: bounds.x - reach,
    y: bounds.y - reach,
    w: bounds.w + 2 * reach,
    h: bounds.h + 2 * reach,
  } as Rect<"world">;
}

/**
 * The ports of every node whose bounds meet `rect`, leaving out the moved nodes and ports
 * that another node covers. The scene's
 * spatial index finds the nodes, so the cost follows the nodes inside the rectangle and not
 * the size of the graph.
 */
export function targetsIn(
  scene: PortScene,
  rect: Rect<"world">,
  moved: ReadonlySet<NodeId>,
): SnapPort[] {
  const ids: NodeId[] = [];
  for (const item of scene.queryRect(rect, "hit")) {
    if (item.kind === "node" && !moved.has(item.id)) ids.push(item.id);
  }
  return ids.flatMap((id) =>
    portsOf(scene, [id], { x: 0, y: 0 }).filter(
      (p) =>
        !scene.portCovered(
          id,
          p.position as Parameters<PortScene["portCovered"]>[1],
          moved,
        ),
    ),
  );
}
