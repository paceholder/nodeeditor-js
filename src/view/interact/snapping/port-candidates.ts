/**
 * The port finder behind alignment and port snapping: given the moved ports and the ports of
 * other nodes, it chooses which port a moved port levels with (per axis) or coincides with. It
 * reads plain data, never the scene or the connection policy, and gives the same answer for any
 * input order, so it is tested with arrays.
 */
import type { PortId, Vec2 } from "../../../core/index.js";
import {
  DEFAULT_PORT_SNAPPING,
  type PortSnappingOptions,
} from "./snap-mode.js";

/** A port with its world position, outward unit normal and orientation in degrees. */
export interface SnapPort {
  readonly port: PortId;
  readonly position: Vec2;
  readonly normal: Vec2;
  /** The way a wire leaves, in degrees clockwise from the right; undefined when it has none. */
  readonly orientation: number | undefined;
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

/** The smallest angle between two snapping ports, as the port snapping option sets it. */
export type MinAngle = PortSnappingOptions["minAngle"];

/** An angle in degrees as the same angle from 0 up to 360; -45 reads as 315. */
function turn(degrees: number): number {
  const r = degrees % 360;
  return r < 0 ? r + 360 : r;
}

/** The angle between two orientations the smaller way round, from 0 to 180. */
export function angleBetween(a: number, b: number): number {
  const d = Math.abs(turn(a) - turn(b));
  return d > 180 ? 360 - d : d;
}

/**
 * Whether two ports may be put together: the angle between the ways their wires leave is at
 * least `minAngle`. A port without an orientation has no relation to another, so it may
 * always. Plain subtraction of degrees, so whole numbers decide exactly.
 */
export function canCoincide(
  a: number | undefined,
  b: number | undefined,
  minAngle: MinAngle = DEFAULT_PORT_SNAPPING.minAngle,
): boolean {
  if (a === undefined || b === undefined) return true;
  return angleBetween(a, b) >= minAngle;
}

/** A moved port and the target port it is made to coincide with. */
export interface CoincideChoice {
  /** The shift that puts the moved port on the target port. */
  readonly shift: Vec2;
  readonly moving: PortId;
  readonly target: PortId;
  /** Distance between the two ports before the shift, in world units. */
  readonly distance: number;
}

export interface CoincideInput {
  readonly moved: readonly SnapPort[];
  readonly targets: readonly SnapPort[];
  /** Largest distance that snaps, in world units. */
  readonly radius: number;
  /** A previous choice is kept up to `radius + hysteresis`. */
  readonly hysteresis: number;
  /** The smallest angle between two ports that snap; the default of the option when left out. */
  readonly minAngle?: MinAngle;
  readonly previous?: CoincideChoice | undefined;
}

function coincideOf(m: SnapPort, t: SnapPort): CoincideChoice {
  return {
    shift: { x: t.position.x - m.position.x, y: t.position.y - m.position.y },
    moving: m.port,
    target: t.port,
    distance: distance(m.position, t.position),
  };
}

/**
 * The pair a node snaps to: the nearest target port within the radius of any moved port, ties
 * to the lower target then moving port ID. Pairs closer in angle than `minAngle` are left out;
 * otherwise every port of another node is a target, whatever the connection policy would say. A previous pair stays while it is within the radius plus
 * the hysteresis.
 */
export function findCoincide(input: CoincideInput): CoincideChoice | undefined {
  const { moved, targets, radius, hysteresis, minAngle, previous } = input;
  if (previous) {
    const m = moved.find((p) => p.port === previous.moving);
    const t = targets.find((p) => p.port === previous.target);
    if (m && t && canCoincide(m.orientation, t.orientation, minAngle)) {
      const kept = coincideOf(m, t);
      if (kept.distance <= radius + hysteresis) return kept;
    }
  }
  let best: CoincideChoice | undefined;
  for (const m of moved) {
    for (const t of targets) {
      if (!canCoincide(m.orientation, t.orientation, minAngle)) continue;
      const c = coincideOf(m, t);
      if (!(c.distance <= radius)) continue;
      if (
        !best ||
        c.distance < best.distance ||
        (c.distance === best.distance &&
          (byId(c.target, best.target) < 0 ||
            (c.target === best.target && byId(c.moving, best.moving) < 0)))
      ) {
        best = c;
      }
    }
  }
  return best;
}

/** A moved port that lies on a target port once the node is shifted. */
export interface CoincidingPair {
  readonly moving: PortId;
  readonly target: PortId;
  readonly position: Vec2;
}

/**
 * Every pair of a moved and a target port that coincide, within `epsilon`, after the moved
 * ports are shifted. With two nodes whose ports match in geometry there is more than one.
 * Ordered by moving then target port ID.
 */
export function coincidingPairs(
  moved: readonly SnapPort[],
  targets: readonly SnapPort[],
  shift: Vec2,
  epsilon: number,
  minAngle?: MinAngle,
): readonly CoincidingPair[] {
  const out: CoincidingPair[] = [];
  for (const m of moved) {
    const at = { x: m.position.x + shift.x, y: m.position.y + shift.y };
    for (const t of targets) {
      if (
        canCoincide(m.orientation, t.orientation, minAngle) &&
        distance(at, t.position) <= epsilon
      ) {
        out.push({ moving: m.port, target: t.port, position: t.position });
      }
    }
  }
  return out.sort(
    (a, b) => byId(a.moving, b.moving) || byId(a.target, b.target),
  );
}
