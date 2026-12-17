/** Which snapping applies: one mode at a time, chosen by the tool option `snapMode`. */

/**
 * `off`: pointer gestures never snap. `grid`: they snap to `gridStep` when one is set.
 * `alignment`: a moved node levels its ports with other nodes' ports and never snaps to the
 * grid. The separate `portSnapping` option works with any mode.
 */
export type SnapMode = "off" | "grid" | "alignment";

/** Port snapping: a moved port is pulled onto a port of another node that comes this close. */
export interface PortSnappingOptions {
  /** Capture distance in CSS pixels of the viewport. */
  readonly radiusPx: number;
  /**
   * Which pairs may snap, by the directions their wires leave: a set, so order and repeats do
   * not matter. `opposite` ports face each other, `perpendicular` ones are at a right angle,
   * `co-directional` ones face the same way. A port without a single direction snaps with any.
   */
  readonly directions: readonly (
    | "opposite"
    | "perpendicular"
    | "co-directional"
  )[];
}

export const DEFAULT_PORT_SNAPPING: PortSnappingOptions = Object.freeze({
  radiusPx: 12,
  directions: Object.freeze(["opposite", "perpendicular"] as const),
});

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
