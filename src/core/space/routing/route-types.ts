/**
 * Router contract.
 *
 * A router turns the two ends of a connection into a path and an outcome. It is a pure,
 * synchronous function of its input; the input is a struct so later changes can add
 * fields (an obstacle query) without reshaping the output. Stored route constraints
 * arrive in `constraints`; a router that does not use them ignores them.
 */
import type { RouteConstraint } from "../../data/model/records.js";
import type { PathGeometry } from "../geometry/path-geometry.js";
import type { Point, Rect } from "../geometry/spaces.js";

type W = "world";

export interface RouteEnd {
  readonly position: Point<W>;
  /** Outward normal; may be zero, non-finite or diagonal. */
  readonly normal: Point<W>;
  /** The end node's body box; undefined for a free end (a connection drag). */
  readonly body: Rect<W> | undefined;
  /**
   * The frame of a group the connection leaves at this end: the end's node is in the group
   * and the other end is not. A router that keeps wires clear of bodies keeps this end's
   * wire clear of the frame as well; a router that does not ignores it. Absent when the
   * connection leaves no group here.
   */
  readonly frame?: Rect<W>;
}

export interface RouteInput {
  /** The connection's first end. */
  readonly first: RouteEnd;
  /** The connection's second end. */
  readonly second: RouteEnd;
  /** The connection's route constraints from the first end to the second; empty when none. */
  readonly constraints: readonly RouteConstraint[];
}

/**
 * How a route turned out. `clearOf` names what the route was checked against and
 * avoids: `nothing`, or the connection's own endpoint nodes. No built-in route claims
 * more.
 */
export interface RouteOutcome {
  readonly status: "complete" | "provisional" | "unroutable";
  readonly clearOf: "nothing" | "endpoint-nodes";
}

export interface ConnectionRoute {
  readonly path: PathGeometry;
  readonly outcome: RouteOutcome;
  /**
   * For each constraint, the index of the path segment (between consecutive vertices of
   * `polylineVertices(path)`) that lies on it, or -1 when the router ignored it. Omitted
   * by routers that ignore constraints.
   */
  readonly realized?: readonly number[];
}

export interface ConnectionRouter {
  route(input: RouteInput): ConnectionRoute;
}
