/**
 * Orthogonal router (D4).
 *
 * Routing is a pure function of the two ends: snap each escape direction to an axis,
 * build a fixed candidate list, keep the valid ones, and choose by fewest bends, then
 * shortest, then fixed tie-breaks. With no valid candidate the best candidate is still
 * returned as a fallback, reported `unroutable` and clear of nothing. A valid route is
 * clear of its endpoint nodes only: unrelated nodes are not checked.
 *
 * The ends are put in a canonical order before routing and the result is reversed back,
 * so swapping the first and second end yields exactly the same vertices in reverse (the escape direction fallback rule,
 * The deterministic and stable routing rule), so the stored order of the ends never changes the route.
 *
 * With route constraints (pinned segments) the candidate families are not used: the route
 * is built by `orthogonal-pins.ts` and `realized` reports the segment of each pin.
 * Pins that lie on a port's own stub line leave the automatic route in place.
 *
 * An end that leaves a group's frame is kept clear of the frame instead of its node's body;
 * the escape direction still comes from the node. A port inside the box it must clear is
 * moved to the box's edge first (`orthogonal-exit.ts`). The frame is a preference: when no
 * route clears it (the other end lies in it, say while a node is dragged out), the
 * connection is routed as if there were no frame.
 */

import type { RouteConstraint } from "../../data/model/records.js";
import {
  type Polyline,
  polylinePath,
  polylineVertices,
} from "../geometry/polyline.js";
import type { Point } from "../geometry/spaces.js";
import { escapeDirection } from "./escape.js";
import {
  type OrthogonalEnd,
  orthogonalCandidates,
} from "./orthogonal-candidates.js";
import { chooseCandidate, isValidCandidate } from "./orthogonal-check.js";
import { joinPorts, toBodyEdge } from "./orthogonal-exit.js";
import { realizedSegments, routeThroughPins } from "./orthogonal-pins.js";
import type {
  ConnectionRoute,
  ConnectionRouter,
  RouteEnd,
  RouteInput,
  RouteOutcome,
} from "./route-types.js";

export interface OrthogonalRouterOptions {
  /** Length of the escape segment at each port, world units. Default 20. */
  readonly clearance?: number;
  /** Corner radius, world units; 0 (default) gives sharp corners. */
  readonly cornerRadius?: number;
}

export const DEFAULT_CLEARANCE = 20;

const COMPLETE: RouteOutcome = {
  status: "complete",
  clearOf: "endpoint-nodes",
};
const UNROUTABLE: RouteOutcome = { status: "unroutable", clearOf: "nothing" };

type W = "world";

/** Lexicographic order of two ends; negative when `a` comes first. */
function compareEnds(a: OrthogonalEnd, b: OrthogonalEnd): number {
  const key = (e: OrthogonalEnd): number[] => [
    e.position.x,
    e.position.y,
    e.dir.x,
    e.dir.y,
    e.body ? 1 : 0,
    e.body?.x ?? 0,
    e.body?.y ?? 0,
    e.body?.w ?? 0,
    e.body?.h ?? 0,
  ];
  const ka = key(a);
  const kb = key(b);
  for (let i = 0; i < ka.length; i++) {
    const d = (ka[i] as number) - (kb[i] as number);
    if (d !== 0 && !Number.isNaN(d)) return d;
  }
  return 0;
}

function reversed(path: Polyline): Polyline {
  const base = { kind: "polyline", p0: path.p1, p1: path.p0 } as const;
  const via = [...path.via].reverse();
  return path.radii
    ? { ...base, via, radii: [...path.radii].reverse() }
    : { ...base, via };
}

function routeOrdered(
  from: OrthogonalEnd,
  to: OrthogonalEnd,
  clearance: number,
  radius: number,
  pins: readonly RouteConstraint[],
): { readonly path: Polyline; readonly outcome: RouteOutcome } {
  const p0 = from.position;
  const p1 = to.position;
  const pinned =
    pins.length > 0 ? routeThroughPins(from, to, pins, clearance) : undefined;
  if (pinned) {
    // The user's pins win over bodies of the endpoint nodes.
    const clear = isValidCandidate(pinned, from, to);
    return {
      path: polylinePath(pinned, radius),
      outcome: clear ? COMPLETE : { status: "complete", clearOf: "nothing" },
    };
  }
  if (p0.x === p1.x && p0.y === p1.y)
    return { path: polylinePath([p0, p1]), outcome: COMPLETE };
  const candidates = orthogonalCandidates(from, to, clearance);
  const best = chooseCandidate(candidates, from, to);
  const points: readonly Point<W>[] = best?.candidate.points ?? [p0, p1];
  return {
    path: polylinePath(points, radius),
    outcome: best?.valid ? COMPLETE : UNROUTABLE,
  };
}

const nonNegative = (v: number | undefined, fallback: number): number =>
  v !== undefined && Number.isFinite(v) && v >= 0 ? v : fallback;

export function createOrthogonalRouter(
  options: OrthogonalRouterOptions = {},
): ConnectionRouter {
  const clearance = nonNegative(options.clearance, DEFAULT_CLEARANCE);
  const radius = nonNegative(options.cornerRadius, 0);
  // The direction comes from the node; the box to clear is the frame the wire leaves, if any.
  const end = (e: RouteEnd, other: Point<W>): OrthogonalEnd => ({
    position: e.position,
    dir: escapeDirection(e.position, e.normal, e.body, other),
    body: e.frame ?? e.body,
  });
  const withoutFrame = ({ frame: _frame, ...rest }: RouteEnd): RouteEnd => rest;
  const router: ConnectionRouter = {
    route(input: RouteInput): ConnectionRoute {
      const routed = routeEnds(input);
      const { first, second } = input;
      if (
        routed.outcome.status !== "unroutable" ||
        (!first.frame && !second.frame)
      )
        return routed;
      return routeEnds({
        ...input,
        first: withoutFrame(first),
        second: withoutFrame(second),
      });
    },
  };
  return router;

  function routeEnds({
    first,
    second,
    constraints,
  }: RouteInput): ConnectionRoute {
    // Coincident ends stay a point: there is nothing to leave a body for.
    const lift =
      first.position.x === second.position.x &&
      first.position.y === second.position.y
        ? (e: OrthogonalEnd) => e
        : toBodyEdge;
    const a = lift(end(first, second.position));
    const b = lift(end(second, first.position));
    const swap = compareEnds(a, b) > 0;
    // Pins are listed from the first end to the second; the canonical walk goes the other way.
    const pins = swap ? [...constraints].reverse() : constraints;
    const routed = swap
      ? routeOrdered(b, a, clearance, radius, pins)
      : routeOrdered(a, b, clearance, radius, pins);
    const ordered = swap ? reversed(routed.path) : routed.path;
    const path =
      a.position === first.position && b.position === second.position
        ? ordered
        : polylinePath(
            joinPorts(
              polylineVertices(ordered),
              first.position,
              second.position,
            ),
            radius,
          );
    if (constraints.length === 0) return { path, outcome: routed.outcome };
    return {
      path,
      outcome: routed.outcome,
      realized: realizedSegments(polylineVertices(path), constraints),
    };
  }
}
