/** Move math for the select/move tool: the capability split of the selected nodes. */
import type { NodeId, Vec2 } from "../../../core/index.js";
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
