/** Which snapping applies: one mode at a time, chosen by the tool option `snapMode`. */

/**
 * `off`: pointer gestures never snap. `grid`: they snap to `gridStep` when one is set.
 * `alignment`: a moved node levels its ports with other nodes' ports and never snaps to the
 * grid.
 */
export type SnapMode = "off" | "grid" | "alignment";

/** The slice of the tool options the snapping decision reads. */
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
