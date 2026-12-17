/**
 * The port finder behind alignment: given the moved ports and the ports of
 * other nodes, it chooses which port a moved port levels with, per axis. It
 * reads plain data, never the scene or the connection policy, and gives the same answer for any
 * input order, so it is tested with arrays.
 */
import type { PortId, Vec2 } from "../../../core/index.js";

/** A port with its world position and outward unit normal. */
export interface SnapPort {
  readonly port: PortId;
  readonly position: Vec2;
  readonly normal: Vec2;
}

export type Axis = "x" | "y";

/**
 * The axes a port levels: a horizontal normal (the wire leaves sideways) levels y, a vertical
 * normal levels x, and a zero, non-finite or exactly diagonal normal levels both.
 */
export function axesOf(normal: Vec2): readonly Axis[] {
  const ax = Math.abs(normal.x);
  const ay = Math.abs(normal.y);
  if (!Number.isFinite(ax) || !Number.isFinite(ay) || ax === ay) {
    return ["x", "y"];
  }
  return ax > ay ? ["y"] : ["x"];
}

/** A chosen level on one axis. `delta` shifts the moved node so the two coordinates are equal. */
export interface LevelChoice {
  readonly axis: Axis;
  readonly delta: number;
  readonly moving: PortId;
  readonly target: PortId;
  /** The two ports' world positions before the shift. */
  readonly movingAt: Vec2;
  readonly targetAt: Vec2;
}

export type Levels = { readonly [A in Axis]?: LevelChoice };

export interface LevelInput {
  readonly moved: readonly SnapPort[];
  readonly targets: readonly SnapPort[];
  /** Largest coordinate difference that still levels, in world units. */
  readonly tolerance: number;
  /** A previous choice is kept up to `tolerance + hysteresis`. */
  readonly hysteresis: number;
  readonly previous?: Levels | undefined;
}

const byId = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function distance(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function levelOf(axis: Axis, m: SnapPort, t: SnapPort): LevelChoice {
  return {
    axis,
    delta: t.position[axis] - m.position[axis],
    moving: m.port,
    target: t.port,
    movingAt: m.position,
    targetAt: t.position,
  };
}

/**
 * A level joins two ports whose wires leave the same way: a side port has nothing to do with
 * the height of a top or bottom port.
 */
function bothLevel(axis: Axis, m: SnapPort, t: SnapPort): boolean {
  return axesOf(m.normal).includes(axis) && axesOf(t.normal).includes(axis);
}

/**
 * A kept level gives way to another port whose distance is under this share of its own. Below
 * one, so that halfway between two ports the choice does not flicker.
 */
const CLEARLY_NEARER = 0.7;

/** Whether `prev` still names a moved and a target port, and the pair is within `limit`. */
function stillHolds(
  prev: LevelChoice,
  moved: readonly SnapPort[],
  targets: readonly SnapPort[],
  limit: number,
): LevelChoice | undefined {
  const m = moved.find((p) => p.port === prev.moving);
  const t = targets.find((p) => p.port === prev.target);
  if (!m || !t || !bothLevel(prev.axis, m, t)) return undefined;
  const next = levelOf(prev.axis, m, t);
  return Math.abs(next.delta) <= limit ? next : undefined;
}

/**
 * The level on each axis: the nearest target port, within the tolerance, of a moved port,
 * both levelling on that axis; ties go to the lower target then moving port ID. A previous choice
 * stays while it is within the tolerance plus the hysteresis, unless another is clearly nearer.
 */
export function findLevels(input: LevelInput): Levels {
  const { moved, targets, tolerance, hysteresis, previous } = input;
  const out: { x?: LevelChoice; y?: LevelChoice } = {};
  for (const axis of ["x", "y"] as const) {
    const prev = previous?.[axis];
    const kept = prev
      ? stillHolds(prev, moved, targets, tolerance + hysteresis)
      : undefined;
    let best: LevelChoice | undefined;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const m of moved) {
      for (const t of targets) {
        if (!bothLevel(axis, m, t)) continue;
        const choice = levelOf(axis, m, t);
        if (!(Math.abs(choice.delta) <= tolerance)) continue;
        const d = distance(m.position, t.position);
        const better =
          d < bestDistance ||
          (d === bestDistance &&
            best !== undefined &&
            (byId(t.port, best.target) < 0 ||
              (t.port === best.target && byId(m.port, best.moving) < 0)));
        if (best === undefined || better) {
          best = choice;
          bestDistance = d;
        }
      }
    }
    const stays =
      kept &&
      !(bestDistance < CLEARLY_NEARER * distance(kept.movingAt, kept.targetAt));
    const chosen = stays ? kept : best;
    if (chosen) out[axis] = chosen;
  }
  return out;
}
