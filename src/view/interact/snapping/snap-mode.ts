/** Which snapping applies: one mode at a time, chosen by the interaction option `snapMode`. */

/**
 * `free`: pointer gestures follow the pointer. `grid`: they snap to `gridStep` when one is set.
 * `alignment`: a moved node levels its ports with other nodes' ports and never snaps to the
 * grid. The separate `portSnapping` option works with any mode.
 */
export type SnapMode = "free" | "grid" | "alignment";

/** Port snapping: a moved port is pulled onto a port of another node that comes this close. */
export interface PortSnappingOptions {
  /** Capture distance in CSS pixels of the viewport. */
  readonly radiusPx: number;
  /**
   * The smallest angle, in degrees, between the orientations of two ports that may snap,
   * measured the smaller way round (0 to 180). The default 45 keeps ports that face the same
   * way apart; 0 lets every pair snap. A port without an orientation snaps with any.
   */
  readonly minAngle: number;
}

export const DEFAULT_PORT_SNAPPING: PortSnappingOptions = Object.freeze({
  radiusPx: 12,
  minAngle: 45,
});

/** The slice of the interaction options the snapping decision reads. */
export interface SnapOptions {
  readonly snapMode: SnapMode;
  readonly gridStep: number | undefined;
}

/**
 * The grid step pointer gestures snap to, or `undefined` when none applies: the mode is not
 * `grid`, or no positive step is set. Keyboard nudging reads `gridStep` itself.
 */
export function activeGridStep(options: SnapOptions): number | undefined {
  const step = options.gridStep;
  return options.snapMode === "grid" && step !== undefined && step > 0
    ? step
    : undefined;
}
