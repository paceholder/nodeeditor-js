/**
 * Port orientation in degrees.
 *
 * An orientation is the direction in which a wire leaves a port, in degrees, clockwise as
 * seen on screen: 0 points right, 90 down, 180 left and 270 up. Node rotation counts
 * quarter turns the same way, so a quarter turn adds 90. Mirroring flips x before the
 * rotation, which turns an angle `a` into `180 - a`. The world orientation is computed
 * from the degrees alone, so whole-number angles stay whole numbers.
 */
import type { QuarterTurns, Vec2 } from "../../data/model/values.js";
import type { Side } from "./port-layout.js";

/** The same angle between 0 (inclusive) and 360 (exclusive); -45 reads as 315. */
export function normalizeDegrees(degrees: number): number {
  const r = degrees % 360;
  const n = r < 0 ? r + 360 : r;
  // `+ 0` removes a negative zero; a tiny negative rest can round up to 360.
  return n >= 360 ? 0 : n + 0;
}

/** Orientation of the outward side of a box. */
export function sideOrientation(side: Side): number {
  switch (side) {
    case "right":
      return 0;
    case "bottom":
      return 90;
    case "left":
      return 180;
    case "top":
      return 270;
  }
}

/**
 * World orientation of a node-local orientation: mirror first (x flips), then turn
 * clockwise by quarter turns, as the node transform does.
 */
export function worldOrientation(
  local: number,
  rotation: QuarterTurns,
  mirrored: boolean,
): number {
  return normalizeDegrees((mirrored ? 180 - local : local) + 90 * rotation);
}

/** Unit vector of an orientation; exact for multiples of 90. */
export function orientationVector(degrees: number): Vec2 {
  const d = normalizeDegrees(degrees);
  if (d === 0) return { x: 1, y: 0 };
  if (d === 90) return { x: 0, y: 1 };
  if (d === 180) return { x: -1, y: 0 };
  if (d === 270) return { x: 0, y: -1 };
  const r = (d * Math.PI) / 180;
  return { x: Math.cos(r), y: Math.sin(r) };
}

/** Decimal places kept when an orientation is read from a vector. */
const PLACES = 1e6;

/**
 * Orientation of a vector, rounded to a millionth of a degree so an exact diagonal reads as
 * a multiple of 45; undefined for a zero or non-finite vector.
 */
export function vectorOrientation(v: Vec2): number | undefined {
  if (!Number.isFinite(v.x) || !Number.isFinite(v.y)) return undefined;
  if (v.x === 0 && v.y === 0) return undefined;
  const degrees = (Math.atan2(v.y, v.x) * 180) / Math.PI;
  return normalizeDegrees(Math.round(degrees * PLACES) / PLACES);
}
