/**
 * Where a connection's decorations go: the whole path, a point along it, or an end found by
 * its port, stacked inward from the end. Pure: tested headlessly.
 */
import {
  type ConnectionRecord,
  endTangents,
  type PathGeometry,
  pathPointAt,
} from "../../../core/index.js";
import {
  byAnchor,
  GAP_PX,
  type P,
  type Placed,
  stack,
  total,
  unit,
} from "./decoration-layout.js";
import type { ConnectionAnchor, Decoration } from "./decoration-types.js";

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
