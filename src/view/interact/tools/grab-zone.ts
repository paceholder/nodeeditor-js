/**
 * Where on a connection it can be pulled off: only close to an end, so the middle of a long
 * wire stays free for selecting it and editing its route. The zone is a quarter of the
 * drawn length from each end, and never shorter than a minimum on screen, so a short wire
 * can still be grabbed. Distances are measured along the path, not in a straight line.
 */
import { type PathGeometry, pathPointAt } from "../../../core/index.js";

export const GRAB_ZONE_FRACTION = 0.25;
/** Shortest grab zone in CSS pixels. */
export const GRAB_ZONE_MIN_PX = 24;
/** How far from the wire, in CSS pixels, the pointer already takes hold of it. */
export const GRAB_DISTANCE_PX = 12;

/** Samples of the path used to measure it. */
const STEPS = 96;

export interface GrabZone {
  /** The end the zone belongs to, which a press there pulls off. */
  readonly end: "first" | "second";
}

/** Length along the path up to each of the samples. */
function measure(path: PathGeometry): number[] {
  const along = [0];
  let last = pathPointAt(path, 0);
  for (let i = 1; i <= STEPS; i++) {
    const next = pathPointAt(path, i / STEPS);
    along.push(
      (along[i - 1] ?? 0) + Math.hypot(next.x - last.x, next.y - last.y),
    );
    last = next;
  }
  return along;
}

/**
 * The grab zone holding the point at path parameter `t`: the one of the nearer end along
 * the path (the second end in the exact middle), or undefined outside both. Where the zones
 * would overlap, the nearer end still wins.
 */
export function grabZoneAt(
  path: PathGeometry,
  t: number,
  zoom: number,
): GrabZone | undefined {
  const along = measure(path);
  const length = along[STEPS] ?? 0;
  const x = Math.min(1, Math.max(0, t)) * STEPS;
  const i = Math.min(STEPS - 1, Math.floor(x));
  const a = along[i] ?? 0;
  const before = a + ((along[i + 1] ?? a) - a) * (x - i);
  const after = length - before;
  const zone = Math.max(length * GRAB_ZONE_FRACTION, GRAB_ZONE_MIN_PX / zoom);
  // A thousandth of a unit of slack keeps the zone's own boundary inside it.
  if (Math.min(before, after) > zone + 1e-3) return undefined;
  return { end: before < after - 1e-3 ? "first" : "second" };
}
