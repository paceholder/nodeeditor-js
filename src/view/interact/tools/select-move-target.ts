/**
 * What a press means to the select-and-move tool: which entity or frame it lands on, and
 * the scrolling a drag on a pinned frame turns into.
 */
import {
  type ConnectionId,
  type GroupId,
  type HitCandidate,
  type NodeId,
  type Point,
  rectContainsPoint,
} from "../../../core/index.js";
import {
  connectionKey,
  groupKey,
  nodeKey,
  type SelectionKey,
} from "../selection/selection-model.js";
import type { PointerInput, ToolContext, ToolEffect } from "./tool-types.js";

export type Target =
  | { readonly kind: "node"; readonly id: NodeId }
  | { readonly kind: "connection"; readonly id: ConnectionId }
  | { readonly kind: "group"; readonly id: GroupId };

/**
 * The topmost group whose frame surrounds a plain press that hit nothing. A press with
 * Shift or the primary modifier is left to the marquee.
 */
function interiorGroup(
  input: PointerInput,
  ctx: ToolContext,
): GroupId | undefined {
  if (input.modifiers.shift || input.modifiers.mod) return undefined;
  if (ctx.options.groups === false) return undefined;
  // Document order is paint order: the last frame holding the point is on top. A pinned
  // frame is background, so its interior is left to the canvas.
  const around = ctx.scene
    .groups()
    .filter((g) => !g.record.pinned && rectContainsPoint(g.frame, input.world));
  return around[around.length - 1]?.id;
}

export function targetOf(
  input: PointerInput,
  hits: readonly HitCandidate[],
  ctx: ToolContext,
): Target | undefined {
  // Nodes, ports and wires inside a frame always win over the frame.
  if (hits.length === 0) {
    const id = interiorGroup(input, ctx);
    return id === undefined ? undefined : { kind: "group", id };
  }
  for (const hit of hits) {
    if (hit.kind === "node") return { kind: "node", id: hit.nodeId };
    if (hit.kind === "connection")
      return { kind: "connection", id: hit.connectionId };
    // A frame's title strip or border; group hits come last.
    if (hit.kind === "group" && ctx.options.groups !== false)
      return { kind: "group", id: hit.groupId };
  }
  return undefined;
}

export function keyOf(target: Target): SelectionKey {
  switch (target.kind) {
    case "node":
      return nodeKey(target.id);
    case "connection":
      return connectionKey(target.id);
    case "group":
      return groupKey(target.id);
  }
}

export const pinned = (target: Target, ctx: ToolContext): boolean =>
  target.kind === "group" && ctx.reader.getGroup(target.id)?.pinned === true;

/** One step of scrolling the view by a pinned frame, from `from` to the pointer. */
export function pan(
  pointerId: number,
  from: Point<"viewport">,
  to: Point<"viewport">,
): {
  readonly state: {
    readonly kind: "panning";
    readonly pointerId: number;
    readonly last: Point<"viewport">;
  };
  readonly effects: readonly ToolEffect[];
} {
  return {
    state: { kind: "panning", pointerId, last: to },
    effects: [
      { type: "cursor", cursor: "grabbing" },
      {
        type: "viewport",
        op: { kind: "panBy", dx: to.x - from.x, dy: to.y - from.y },
      },
    ],
  };
}
