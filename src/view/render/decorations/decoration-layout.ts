/**
 * Where decorations go. Several decorations on one anchor stack in the policy's order without
 * overlapping: inside a node corner as a row going inward along the edge, at the middle of an
 * edge as a row centred on it, at a port and at a wire end one after another inward. A node
 * too small for a row shows only the row's first decoration. Pure: tested headlessly.
 */
import {
  applyPoint,
  applyVector,
  type ConnectionRecord,
  endTangents,
  type NodeEntry,
  type PathGeometry,
  pathPointAt,
  type Rect,
} from "../../../core/index.js";
import type {
  ConnectionAnchor,
  Decoration,
  DecorationPlace,
  NodeAnchor,
  NodePoint,
} from "./decoration-types.js";

/** Distance of a node point from the body's edges, CSS pixels. */
export const INSET_PX = 4;
/** Clear space between stacked decorations, CSS pixels. */
export const GAP_PX = 3;

export interface Placed<D> {
  readonly decoration: D;
  readonly place: DecorationPlace;
}

type P = { readonly x: number; readonly y: number };

/** Group by anchor, keeping first-seen order of anchors and decorations. */
function byAnchor<A, D extends Decoration<A>>(
  list: readonly D[],
  keyOf: (anchor: A) => string,
): D[][] {
  const groups = new Map<string, D[]>();
  for (const d of list) {
    const key = keyOf(d.anchor);
    const g = groups.get(key);
    if (g) g.push(d);
    else groups.set(key, [d]);
  }
  return [...groups.values()];
}

/** Lay a stack from `origin` along `dir`, each slot centred `side` away across it. */
function stack<D>(
  items: readonly D[],
  spans: readonly number[],
  origin: P,
  dir: P,
  across: P,
  gap: number,
): Placed<D>[] {
  const out: Placed<D>[] = [];
  let at = 0;
  items.forEach((decoration, i) => {
    const span = spans[i] ?? 0;
    const start = { x: origin.x + dir.x * at, y: origin.y + dir.y * at };
    const center = {
      x: start.x + dir.x * (span / 2) + across.x * (span / 2),
      y: start.y + dir.y * (span / 2) + across.y * (span / 2),
    };
    out.push({
      decoration,
      place: {
        kind: "point",
        start,
        center,
        direction: dir,
      } as DecorationPlace,
    });
    at += span + gap;
  });
  return out;
}

const total = (spans: readonly number[], gap: number): number =>
  spans.reduce((a, b) => a + b, 0) + gap * Math.max(0, spans.length - 1);

interface PointFrame {
  readonly origin: P;
  readonly dir: P;
  readonly across: P;
  /** Room along the row inside the body. */
  readonly room: number;
  readonly centred: boolean;
}

function pointFrame(
  b: Rect<"local">,
  point: NodePoint,
  inset: number,
): PointFrame {
  const l = b.x + inset;
  const r = b.x + b.w - inset;
  const t = b.y + inset;
  const bo = b.y + b.h - inset;
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const row = b.w - 2 * inset;
  const col = b.h - 2 * inset;
  switch (point) {
    case "top-left":
      return {
        origin: { x: l, y: t },
        dir: { x: 1, y: 0 },
        across: { x: 0, y: 1 },
        room: row,
        centred: false,
      };
    case "top-right":
      return {
        origin: { x: r, y: t },
        dir: { x: -1, y: 0 },
        across: { x: 0, y: 1 },
        room: row,
        centred: false,
      };
    case "bottom-left":
      return {
        origin: { x: l, y: bo },
        dir: { x: 1, y: 0 },
        across: { x: 0, y: -1 },
        room: row,
        centred: false,
      };
    case "bottom-right":
      return {
        origin: { x: r, y: bo },
        dir: { x: -1, y: 0 },
        across: { x: 0, y: -1 },
        room: row,
        centred: false,
      };
    case "top":
      return {
        origin: { x: cx, y: t },
        dir: { x: 1, y: 0 },
        across: { x: 0, y: 1 },
        room: row,
        centred: true,
      };
    case "bottom":
      return {
        origin: { x: cx, y: bo },
        dir: { x: 1, y: 0 },
        across: { x: 0, y: -1 },
        room: row,
        centred: true,
      };
    case "left":
      return {
        origin: { x: l, y: cy },
        dir: { x: 0, y: 1 },
        across: { x: 1, y: 0 },
        room: col,
        centred: true,
      };
    case "right":
      return {
        origin: { x: r, y: cy },
        dir: { x: 0, y: 1 },
        across: { x: -1, y: 0 },
        room: col,
        centred: true,
      };
  }
}

const nodeAnchorKey = (a: NodeAnchor): string =>
  typeof a === "string" ? a : `port:${a.port}`;

/**
 * Places of a node's decorations in node-local space. `bounds` is the body in local space;
 * `px` local units per CSS pixel; `spanOf` the room each decoration takes.
 */
export function placeNodeDecorations<D extends Decoration<NodeAnchor>>(
  entry: NodeEntry,
  bounds: Rect<"local">,
  list: readonly D[],
  px: number,
  spanOf: (d: D) => number,
): Placed<D>[] {
  const out: Placed<D>[] = [];
  const gap = GAP_PX * px;
  for (const group of byAnchor<NodeAnchor, D>(list, nodeAnchorKey)) {
    const anchor = group[0]?.anchor;
    if (anchor === undefined) continue;
    if (anchor === "outline") {
      for (const d of group)
        out.push({
          decoration: d,
          place: { kind: "outline", shape: entry.hitShape },
        });
      continue;
    }
    if (typeof anchor !== "string") {
      const port = entry.anchors.find((a) => a.portId === anchor.port);
      if (!port) continue;
      const at = applyPoint(entry.toLocal, port.position);
      const n = applyVector(entry.toLocal, port.normal);
      const dir = unit({ x: -n.x, y: -n.y });
      const spans = group.map(spanOf);
      out.push(...stack(group, spans, at, dir, { x: 0, y: 0 }, gap));
      continue;
    }
    const f = pointFrame(bounds, anchor, INSET_PX * px);
    let items = group;
    let spans = group.map(spanOf);
    if (total(spans, gap) > f.room) {
      items = group.slice(0, 1);
      spans = spans.slice(0, 1);
    }
    const shift = f.centred ? total(spans, gap) / 2 : 0;
    const origin = {
      x: f.origin.x - f.dir.x * shift,
      y: f.origin.y - f.dir.y * shift,
    };
    out.push(...stack(items, spans, origin, f.dir, f.across, gap));
  }
  return out;
}

const connectionAnchorKey = (a: ConnectionAnchor): string =>
  a === "path" ? "path" : "end" in a ? `end:${a.end}` : `along:${a.along}`;

/** The unit tangent of a path at parameter `t`, in the direction of travel. */
function tangentAt(path: PathGeometry, t: number): P {
  const e = 1e-3;
  const a = pathPointAt(path, Math.max(0, t - e));
  const b = pathPointAt(path, Math.min(1, t + e));
  return unit({ x: b.x - a.x, y: b.y - a.y });
}

/**
 * What the wire layout reads: the path, and the ends in the order it runs, to find an end by
 * its port. A scene entry is one; so is the provisional wire of a connect gesture.
 */
export interface WireShape {
  readonly path: PathGeometry | undefined;
  readonly record: Pick<ConnectionRecord, "ends">;
}

/** Places of a connection's decorations in world space. */
export function placeConnectionDecorations<
  D extends Decoration<ConnectionAnchor>,
>(
  entry: WireShape,
  list: readonly D[],
  px: number,
  spanOf: (d: D) => number,
): Placed<D>[] {
  const path = entry.path;
  if (!path) return [];
  const out: Placed<D>[] = [];
  const gap = GAP_PX * px;
  const tangents = endTangents(path);
  const none = { x: 0, y: 0 };
  for (const group of byAnchor<ConnectionAnchor, D>(
    list,
    connectionAnchorKey,
  )) {
    const anchor = group[0]?.anchor;
    if (anchor === undefined) continue;
    if (anchor === "path") {
      for (const d of group)
        out.push({ decoration: d, place: { kind: "path", path } });
      continue;
    }
    const spans = group.map(spanOf);
    if ("end" in anchor) {
      const [first, second] = entry.record.ends;
      // A connection from a port to itself is not allowed, so one end matches.
      if (first.port === anchor.end)
        out.push(
          ...stack(group, spans, path.p0, unit(tangents.start), none, gap),
        );
      else if (second.port === anchor.end) {
        const t = tangents.end;
        out.push(
          ...stack(
            group,
            spans,
            path.p1,
            unit({ x: -t.x, y: -t.y }),
            none,
            gap,
          ),
        );
      }
      continue;
    }
    const at = pathPointAt(path, anchor.along);
    const dir = tangentAt(path, anchor.along);
    const half = total(spans, gap) / 2;
    const origin = { x: at.x - dir.x * half, y: at.y - dir.y * half };
    out.push(...stack(group, spans, origin, dir, none, gap));
  }
  return out;
}

function unit(v: P): P {
  const l = Math.hypot(v.x, v.y);
  return l === 0 ? { x: 0, y: 0 } : { x: v.x / l, y: v.y / l };
}
