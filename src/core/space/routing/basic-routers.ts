/**
 * Straight and cubic-Bezier routers. They check nothing, so their outcome is
 * complete and clear of nothing.
 */
import { bezierPath, straightPath } from "../geometry/connection-paths.js";
import type { ConnectionRouter, RouteOutcome } from "./route-types.js";

const UNCHECKED: RouteOutcome = { status: "complete", clearOf: "nothing" };

export function createStraightRouter(): ConnectionRouter {
  return {
    route: ({ first, second }) => ({
      path: straightPath(first.position, second.position),
      outcome: UNCHECKED,
    }),
  };
}

/** Handles follow the end normals (see `bezierPath`). */
export function createBezierRouter(): ConnectionRouter {
  return {
    route: ({ first, second }) => ({
      path: bezierPath(
        first.position,
        first.normal,
        second.position,
        second.normal,
      ),
      outcome: UNCHECKED,
    }),
  };
}
