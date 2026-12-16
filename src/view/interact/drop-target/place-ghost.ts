/** Where a dropped item lands: the pointer is its centre, the top-left corner snaps. */
import type { Point, Size } from "../../../core/index.js";
import { roundToStep } from "../snapping/grid-snap.js";

export interface GhostPlacement {
  readonly topLeft: Point<"world">;
  readonly centre: Point<"world">;
}

/**
 * The ghost is centred on `pointer`. With an active grid step (see `activeGridStep`) its top-left corner snaps to the
 * grid, as a moved node's does, and the centre follows from the corner; without one
 * nothing snaps.
 */
export function placeGhost(
  pointer: Point<"world">,
  size: Size,
  gridStep: number | undefined,
): GhostPlacement {
  const snap = (v: number): number =>
    gridStep === undefined || !(gridStep > 0) ? v : roundToStep(v, gridStep);
  const topLeft = {
    x: snap(pointer.x - size.width / 2),
    y: snap(pointer.y - size.height / 2),
  } as Point<"world">;
  const centre = {
    x: topLeft.x + size.width / 2,
    y: topLeft.y + size.height / 2,
  } as Point<"world">;
  return { topLeft, centre };
}
