/** Move math for the select/move tool: drag offset, grid snapping, capability split. */
import type { NodeId, Point, Vec2 } from "../../../core/index.js";
import type { ToolContext } from "./tool-types.js";

export interface MoveOrigin {
  readonly id: NodeId;
  readonly position: Vec2;
  /**
   * From `position` to the top-left of the node's displayed bounds (the body box after
   * rotation and mirroring), read at the press. Zero when the scene has no entry.
   */
  readonly corner: Vec2;
}

/**
 * Offset to apply to every moved node. With snapping on and Alt not held, the top-left of
 * the anchor node's displayed bounds lands on the grid and the others follow by the same
 * offset, which preserves their relative positions (D6).
 */
export function dragOffset(
  start: Point<"world">,
  current: Point<"world">,
  anchor: MoveOrigin | undefined,
  gridStep: number | undefined,
  suppressSnap: boolean,
): Vec2 {
  const raw = { x: current.x - start.x, y: current.y - start.y };
  if (!anchor || gridStep === undefined || gridStep <= 0 || suppressSnap) {
    return raw;
  }
  const snap = (v: number): number => Math.round(v / gridStep) * gridStep;
  const at = {
    x: anchor.position.x + anchor.corner.x,
    y: anchor.position.y + anchor.corner.y,
  };
  return {
    x: snap(at.x + raw.x) - at.x,
    y: snap(at.y + raw.y) - at.y,
  };
}

export interface MovePartition {
  readonly movable: readonly MoveOrigin[];
  /** Selected nodes a capability keeps in place. */
  readonly locked: readonly NodeId[];
}

export function partitionMovable(
  ids: readonly NodeId[],
  ctx: ToolContext,
): MovePartition {
  const movable: MoveOrigin[] = [];
  const locked: NodeId[] = [];
  for (const id of ids) {
    const node = ctx.reader.getNode(id);
    if (!node) continue;
    if (ctx.can("move", id).available) {
      const bounds = ctx.scene.node(id)?.bodyBounds;
      movable.push({
        id,
        position: node.position,
        corner: bounds
          ? { x: bounds.x - node.position.x, y: bounds.y - node.position.y }
          : { x: 0, y: 0 },
      });
    } else {
      locked.push(id);
    }
  }
  return { movable, locked };
}
