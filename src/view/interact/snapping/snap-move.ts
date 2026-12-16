/** The snap of a node move: the offset to apply to every moved node. */
import type { Point, Vec2 } from "../../../core/index.js";
import { roundToStep } from "./grid-snap.js";
import { activeGridStep, type SnapOptions } from "./snap-mode.js";

/** The node a move is measured from: its position and the offset to its displayed top-left. */
export interface SnapAnchor {
  readonly position: Vec2;
  /**
   * From `position` to the top-left of the node's displayed bounds (the body box after
   * rotation and mirroring), read at the press.
   */
  readonly corner: Vec2;
}

export interface SnapMoveInput {
  readonly start: Point<"world">;
  readonly current: Point<"world">;
  readonly anchor: SnapAnchor | undefined;
  readonly options: SnapOptions;
  /** The suppression modifier is held: nothing snaps for this gesture. */
  readonly suppress: boolean;
}

export interface SnapMoveResult {
  readonly offset: Vec2;
}

/**
 * Offset to apply to every moved node. In `grid` mode with a step set and no suppression, the
 * top-left of the anchor node's displayed bounds lands on the grid and the others follow by the
 * same offset, which preserves their relative positions. Otherwise the offset is the raw drag.
 */
export function snapMove(input: SnapMoveInput): SnapMoveResult {
  const raw = {
    x: input.current.x - input.start.x,
    y: input.current.y - input.start.y,
  };
  const step = activeGridStep(input.options);
  const { anchor } = input;
  if (!anchor || step === undefined || input.suppress) return { offset: raw };
  const at = {
    x: anchor.position.x + anchor.corner.x,
    y: anchor.position.y + anchor.corner.y,
  };
  return {
    offset: {
      x: roundToStep(at.x + raw.x, step) - at.x,
      y: roundToStep(at.y + raw.y, step) - at.y,
    },
  };
}
