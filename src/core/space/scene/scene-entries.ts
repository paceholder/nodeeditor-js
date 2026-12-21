/**
 * Cached per-entity records of the geometry scene.
 *
 * Entries are derived data: they are rebuilt from model records and geometry
 * registrations and never edited by hand. Every bound here is in world space.
 *
 * A node or connection whose bounds come out non-finite (a geometry or router that
 * returns NaN, say) gets no entry and no path: it is neither painted nor hit, and it can
 * never reach the spatial index, where one bad box would hide every other entry.
 */

import type {
  ConnectionId,
  GroupId,
  NodeId,
  PortId,
} from "../../base/ids/ids.js";
import type { ConnectionRecord, NodeRecord } from "../../data/model/records.js";
import {
  type Affine2,
  affine,
  applyPoint,
  applyVector,
  compose,
  invert,
  isFiniteAffine,
} from "../geometry/affine.js";
import type { NodeGeometry, NodeView } from "../geometry/node-geometry.js";
import { nodeTransform } from "../geometry/node-transform.js";
import {
  vectorOrientation,
  worldOrientation,
} from "../geometry/orientation.js";
import {
  isFinitePath,
  type PathGeometry,
  pathBounds,
} from "../geometry/path-geometry.js";
import { controlBounds, splitPath } from "../geometry/path-pieces.js";
import {
  inflateRect,
  rectBottom,
  transformRect,
  unionRects,
} from "../geometry/rect.js";
import { type Shape, shapeBounds } from "../geometry/shapes.js";
import {
  isFinitePoint,
  isFiniteRect,
  type Point,
  type Rect,
  rect,
} from "../geometry/spaces.js";
import type {
  ConnectionRouter,
  RouteEnd,
  RouteOutcome,
} from "../routing/route-types.js";
import { exitFrame } from "./exit-frame.js";

type W = "world";

export interface WorldAnchor {
  readonly portId: PortId;
  readonly position: Point<W>;
  /** Outward unit normal in world space. */
  readonly normal: Point<W>;
  /**
   * The direction a wire leaves in world space, in degrees between 0 and 360, clockwise as
   * seen on screen (0 right, 90 down). Undefined when the port has no direction (a zero
   * normal and no orientation).
   */
  readonly orientation: number | undefined;
  readonly captureRadiusPx: number;
}

export interface NodeEntry {
  readonly id: NodeId;
  readonly record: NodeRecord;
  /** Insertion sequence; the paint-order tie-break. */
  readonly seq: number;
  readonly toWorld: Affine2<"local", W>;
  readonly toLocal: Affine2<W, "local">;
  /** Hit shape in node-local space. */
  readonly hitShape: Shape;
  readonly bodyBounds: Rect<W>;
  /** The body with the label under it, if the geometry declares one: what a group frame covers. */
  readonly extentBounds: Rect<W>;
  readonly hitBounds: Rect<W>;
  readonly paintedBounds: Rect<W>;
  /** Index bounds: hit and painted bounds together. */
  readonly indexBounds: Rect<W>;
  readonly anchors: readonly WorldAnchor[];
}

export interface ConnectionEntry {
  readonly id: ConnectionId;
  readonly record: ConnectionRecord;
  readonly seq: number;
  /** Undefined when an endpoint has no anchor (the connection is neither painted nor hit). */
  readonly path: PathGeometry | undefined;
  /** How the route turned out; undefined when pathless. */
  readonly route: RouteOutcome | undefined;
  /** Path segment realizing each route constraint, -1 when ignored. */
  readonly realized?: readonly number[];
  /** Path bounds grown by the stroke margin. */
  readonly paintedBounds: Rect<W> | undefined;
  /** The path split into pieces for the spatial index; empty without a path. */
  readonly segments: readonly PathGeometry[];
  /** Index box of each piece: its control-point box grown by the same margin. */
  readonly segmentBounds: readonly Rect<W>[];
}

export function buildNodeEntry(
  view: NodeView,
  seq: number,
  geometry: NodeGeometry,
): NodeEntry | undefined {
  const record = view.node;
  const toWorld = nodeTransform(record);
  const inverse = invert(toWorld);
  if (!inverse.ok || !isFiniteAffine(toWorld)) return undefined;
  const hitShape = geometry.hitShape(view);
  const hitBounds = transformRect(toWorld, shapeBounds(hitShape));
  const bodyBounds = transformRect(toWorld, geometry.bodyBounds(view));
  // The label stands upright under the body's world box, whatever the rotation, centred on
  // it and at least as wide as it.
  const labelHeight = geometry.labelBelow?.(view) ?? 0;
  const declared = geometry.labelWidth?.(view) ?? 0;
  const labelWidth = Math.max(
    bodyBounds.w,
    Number.isFinite(declared) ? declared : 0,
  );
  const extentBounds =
    labelHeight > 0
      ? unionRects(
          bodyBounds,
          rect<W>(
            bodyBounds.x + (bodyBounds.w - labelWidth) / 2,
            rectBottom(bodyBounds),
            labelWidth,
            labelHeight,
          ),
        )
      : bodyBounds;
  const paintedBounds = unionRects(
    transformRect(toWorld, geometry.paintedBounds(view)),
    extentBounds,
  );
  const anchors = geometry.anchors(view).map((a): WorldAnchor => {
    const normal = applyVector(toWorld, a.normal);
    return {
      portId: a.portId,
      position: applyPoint(toWorld, a.position),
      normal,
      orientation:
        a.orientation !== undefined && Number.isFinite(a.orientation)
          ? worldOrientation(a.orientation, record.rotation, record.mirrored)
          : vectorOrientation(normal),
      captureRadiusPx: a.captureRadiusPx,
    };
  });
  const finite =
    isFiniteRect(hitBounds) &&
    isFiniteRect(paintedBounds) &&
    isFiniteRect(bodyBounds) &&
    isFiniteRect(extentBounds) &&
    anchors.every(
      (a) =>
        isFinitePoint(a.position) &&
        isFinitePoint(a.normal) &&
        Number.isFinite(a.captureRadiusPx),
    );
  if (!finite) return undefined;
  return {
    id: record.id,
    record,
    seq,
    toWorld,
    toLocal: inverse.value,
    hitShape,
    bodyBounds,
    extentBounds,
    hitBounds,
    paintedBounds,
    indexBounds: unionRects(hitBounds, paintedBounds),
    anchors,
  };
}

/**
 * `e` moved by (`dx`, `dy`) in world space, as a preview shows a node being dragged: the
 * transforms, every world box and every anchor move together, so a preview built from it
 * reads the same boxes the scene would build at the new place.
 */
export function translateNodeEntry(
  e: NodeEntry,
  dx: number,
  dy: number,
): NodeEntry {
  const move = affine<W, W>(1, 0, 0, 1, dx, dy);
  const back = affine<W, W>(1, 0, 0, 1, -dx, -dy);
  const shift = (r: Rect<W>): Rect<W> => rect<W>(r.x + dx, r.y + dy, r.w, r.h);
  return {
    ...e,
    toWorld: compose(move, e.toWorld),
    toLocal: compose(e.toLocal, back),
    bodyBounds: shift(e.bodyBounds),
    extentBounds: shift(e.extentBounds),
    hitBounds: shift(e.hitBounds),
    paintedBounds: shift(e.paintedBounds),
    indexBounds: shift(e.indexBounds),
    anchors: e.anchors.map(
      (a): WorldAnchor => ({
        ...a,
        position: { x: a.position.x + dx, y: a.position.y + dy },
      }),
    ),
  };
}

export function anchorOf(
  entry: NodeEntry | undefined,
  port: PortId,
): WorldAnchor | undefined {
  return entry?.anchors.find((a) => a.portId === port);
}

/** A route end at `anchor` of `node`, with the frame it leaves when the other end is outside its group. */
function routeEnd(
  anchor: WorldAnchor,
  node: NodeEntry | undefined,
  other: NodeEntry | undefined,
  frameOf: (group: GroupId) => Rect<"world"> | undefined,
): RouteEnd {
  const frame = exitFrame(node?.record.group, other?.record.group, frameOf);
  return {
    position: anchor.position,
    normal: anchor.normal,
    body: node?.bodyBounds,
    ...(frame ? { frame } : {}),
  };
}

export function buildConnectionEntry(
  record: ConnectionRecord,
  seq: number,
  nodes: (id: NodeId) => NodeEntry | undefined,
  router: ConnectionRouter,
  margin: number,
  frameOf: (group: GroupId) => Rect<"world"> | undefined = () => undefined,
): ConnectionEntry {
  const [firstEnd, secondEnd] = record.ends;
  const firstNode = nodes(firstEnd.node);
  const secondNode = nodes(secondEnd.node);
  const first = anchorOf(firstNode, firstEnd.port);
  const second = anchorOf(secondNode, secondEnd.port);
  if (!first || !second) {
    return pathless(record, seq);
  }
  const { path, outcome, realized } = router.route({
    first: routeEnd(first, firstNode, secondNode, frameOf),
    second: routeEnd(second, secondNode, firstNode, frameOf),
    constraints: record.route ?? [],
  });
  if (!isFinitePath(path)) {
    return pathless(record, seq);
  }
  const segments = splitPath(path);
  const paintedBounds = inflateRect(pathBounds(path), margin);
  const segmentBounds = segments.map((s) =>
    inflateRect(controlBounds(s), margin),
  );
  if (!isFiniteRect(paintedBounds) || !segmentBounds.every(isFiniteRect)) {
    return pathless(record, seq);
  }
  return {
    id: record.id,
    record,
    seq,
    path,
    route: outcome,
    ...(realized ? { realized } : {}),
    paintedBounds,
    segments,
    segmentBounds,
  };
}

function pathless(record: ConnectionRecord, seq: number): ConnectionEntry {
  return {
    id: record.id,
    record,
    seq,
    path: undefined,
    route: undefined,
    paintedBounds: undefined,
    segments: [],
    segmentBounds: [],
  };
}
