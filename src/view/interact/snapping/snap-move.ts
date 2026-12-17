/** The snap of a node move: the offset to apply to every moved node, and what to draw for it. */
import type { NodeId, Point, Vec2 } from "../../../core/index.js";
import { roundToStep } from "./grid-snap.js";
import {
  type CoincideChoice,
  type CoincidingPair,
  coincidingPairs,
  findCoincide,
  findLevels,
  type Levels,
} from "./port-candidates.js";
import {
  boundsOf,
  type PortScene,
  portsOf,
  reachRect,
  targetsIn,
} from "./port-targets.js";
import {
  activeGridStep,
  type PortSnappingOptions,
  type SnapOptions,
} from "./snap-mode.js";

/** The node a move is measured from: its position and the offset to its displayed top-left. */
export interface SnapAnchor {
  readonly position: Vec2;
  /**
   * From `position` to the top-left of the node's displayed bounds (the body box after
   * rotation and mirroring), read at the press.
   */
  readonly corner: Vec2;
}

/** What the last step chose, kept by the tool so the next step has hysteresis. */
export interface SnapMemory {
  readonly levels?: Levels;
  readonly coincide?: CoincideChoice;
}

/** A line to draw between two ports that are levelled. */
export interface AlignmentGuide {
  readonly axis: "x" | "y";
  readonly from: Vec2;
  readonly to: Vec2;
}

/** What `snapMove` reads of the scene and the view; omitted: grid and raw offsets only. */
export interface PortSnapContext {
  readonly scene: PortScene;
  /** The nodes that move, locked ones left out. */
  readonly moved: readonly NodeId[];
  readonly zoom: number;
  /** Ports are drawn at this zoom; below it alignment and port snapping do nothing. */
  readonly portsVisible: boolean;
  readonly portRadiusPx: number;
  readonly memory: SnapMemory;
}

export interface SnapMoveInput {
  readonly start: Point<"world">;
  readonly current: Point<"world">;
  readonly anchor: SnapAnchor | undefined;
  readonly options: SnapOptions & {
    readonly alignmentReach?: number;
    readonly portSnapping?: PortSnappingOptions | false;
  };
  /** The suppression modifier is held: nothing snaps for this gesture. */
  readonly suppress: boolean;
  readonly ports?: PortSnapContext | undefined;
}

export interface SnapMoveResult {
  readonly offset: Vec2;
  readonly guides: readonly AlignmentGuide[];
  readonly snaps: readonly CoincidingPair[];
  readonly memory: SnapMemory;
}

const NONE: SnapMemory = {};

/**
 * Offset to apply to every moved node. In order, the first that applies decides: port snapping
 * (a moved port within the radius of another node's port, both axes), alignment (per axis, a
 * port levelled with another node's port), the grid (the top-left of the anchor's displayed
 * bounds on the step, the others following by the same offset) and the raw drag. Suppression
 * gives the raw drag.
 */
export function snapMove(input: SnapMoveInput): SnapMoveResult {
  const raw = {
    x: input.current.x - input.start.x,
    y: input.current.y - input.start.y,
  };
  const plain = (offset: Vec2): SnapMoveResult => ({
    offset,
    guides: [],
    snaps: [],
    memory: NONE,
  });
  if (input.suppress || !input.anchor) return plain(raw);
  const byPorts = snapToPorts(input, raw);
  if (byPorts) return byPorts;
  return plain(snapToGrid(input, raw));
}

function snapToGrid(input: SnapMoveInput, raw: Vec2): Vec2 {
  const step = activeGridStep(input.options);
  const { anchor } = input;
  if (!anchor || step === undefined) return raw;
  const at = {
    x: anchor.position.x + anchor.corner.x,
    y: anchor.position.y + anchor.corner.y,
  };
  return {
    x: roundToStep(at.x + raw.x, step) - at.x,
    y: roundToStep(at.y + raw.y, step) - at.y,
  };
}

/** Port snapping, then alignment; undefined when neither captures or both are off. */
function snapToPorts(
  input: SnapMoveInput,
  raw: Vec2,
): SnapMoveResult | undefined {
  const ctx = input.ports;
  const { options } = input;
  const snapping = options.portSnapping || undefined;
  const aligning = options.snapMode === "alignment";
  if (!ctx?.portsVisible || (!snapping && !aligning)) return undefined;
  const bounds = boundsOf(ctx.scene, ctx.moved, raw);
  if (!bounds) return undefined;
  const radius = snapping ? snapping.radiusPx / ctx.zoom : 0;
  const tolerance = (ctx.portRadiusPx * 2) / ctx.zoom;
  const rect = reachRect(
    bounds,
    aligning ? (options.alignmentReach ?? 1) : 0,
    Math.max(radius, tolerance) * 1.5,
  );
  const targets = targetsIn(ctx.scene, rect, new Set(ctx.moved));
  const moved = portsOf(ctx.scene, ctx.moved, raw);

  if (snapping) {
    const choice = findCoincide({
      moved,
      targets,
      radius,
      ...(snapping && { directions: snapping.directions }),
      hysteresis: radius / 3,
      previous: ctx.memory.coincide,
    });
    if (choice) {
      const shift = choice.shift;
      return {
        offset: { x: raw.x + shift.x, y: raw.y + shift.y },
        guides: [],
        snaps: coincidingPairs(
          moved,
          targets,
          shift,
          0.5 / ctx.zoom,
          snapping ? snapping.directions : undefined,
        ),
        memory: { coincide: choice },
      };
    }
  }
  if (!aligning) return undefined;
  const levels = findLevels({
    moved,
    targets,
    tolerance,
    hysteresis: tolerance / 2,
    previous: ctx.memory.levels,
  });
  const dx = levels.x?.delta ?? 0;
  const dy = levels.y?.delta ?? 0;
  const guides: AlignmentGuide[] = [];
  for (const choice of [levels.x, levels.y]) {
    if (!choice) continue;
    guides.push({
      axis: choice.axis,
      from: { x: choice.movingAt.x + dx, y: choice.movingAt.y + dy },
      to: choice.targetAt,
    });
  }
  return {
    offset: { x: raw.x + dx, y: raw.y + dy },
    guides,
    snaps: [],
    memory: { levels },
  };
}
