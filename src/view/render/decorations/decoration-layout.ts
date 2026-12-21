/**
 * Where decorations go. Several decorations on one anchor stack in the policy's order without
 * overlapping: inside a node corner as a row going inward along the edge, at the middle of an
 * edge as a row centred on it, at a port and at a wire end one after another inward. A node
 * too small for a row shows only the row's first decoration. Pure: tested headlessly. This file
 * holds the stacking and the node anchors; `decoration-wire-layout.ts` the connection anchors.
 */
import {
  applyPoint,
  applyVector,
  type NodeEntry,
  type Rect,
} from "../../../core/index.js";
import { nodeOutline } from "../primitives/node-outline.js";
import type {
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

export type P = { readonly x: number; readonly y: number };

/** Group by anchor, keeping first-seen order of anchors and decorations. */
export function byAnchor<A, D extends Decoration<A>>(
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
export function stack<D>(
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

export const total = (spans: readonly number[], gap: number): number =>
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
 * `px` local units per CSS pixel; `spanOf` the room each decoration takes; `radius` the
 * node's corner radius, which rounds an outline that is the body's rectangle.
 */
export function placeNodeDecorations<D extends Decoration<NodeAnchor>>(
  entry: NodeEntry,
  bounds: Rect<"local">,
  list: readonly D[],
  px: number,
  spanOf: (d: D) => number,
  radius: number,
): Placed<D>[] {
  const out: Placed<D>[] = [];
  const gap = GAP_PX * px;
  for (const group of byAnchor<NodeAnchor, D>(list, nodeAnchorKey)) {
    const anchor = group[0]?.anchor;
    if (anchor === undefined) continue;
    if (anchor === "outline") {
      const shape = nodeOutline(entry.hitShape, radius);
      for (const d of group)
        out.push({ decoration: d, place: { kind: "outline", shape } });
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

export function unit(v: P): P {
  const l = Math.hypot(v.x, v.y);
  return l === 0 ? { x: 0, y: 0 } : { x: v.x / l, y: v.y / l };
}
