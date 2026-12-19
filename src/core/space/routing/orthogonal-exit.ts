/**
 * Leaving the box an orthogonal end must clear before its first bend.
 *
 * That box is the end's body, or the frame of the group the wire leaves. A port inside it
 * (every member's port inside its group's frame, or a symbol's pin inside its own box) is
 * moved along its escape direction to the box's edge before routing, so the clearance
 * counts from there; afterwards the port is joined back onto the finished path. Ports on
 * the edge, the common case, are not moved and route as before.
 */
import type { Point, Rect } from "../geometry/spaces.js";
import type { OrthogonalEnd } from "./orthogonal-candidates.js";

type W = "world";

/** How far `p` lies inside `box` along `dir`, up to the edge it leaves by; 0 on the edge or outside. */
function depthInside(p: Point<W>, dir: Point<W>, box: Rect<W>): number {
  const inside =
    p.x > box.x && p.x < box.x + box.w && p.y > box.y && p.y < box.y + box.h;
  if (!inside) return 0;
  if (dir.x > 0) return box.x + box.w - p.x;
  if (dir.x < 0) return p.x - box.x;
  if (dir.y > 0) return box.y + box.h - p.y;
  return p.y - box.y;
}

/** `end` moved along its escape direction to the edge of its body, when its port lies inside. */
export function toBodyEdge(end: OrthogonalEnd): OrthogonalEnd {
  const d = end.body ? depthInside(end.position, end.dir, end.body) : 0;
  if (d === 0) return end;
  const { position: p, dir } = end;
  return { ...end, position: { x: p.x + dir.x * d, y: p.y + dir.y * d } };
}

const sameLine = (a: Point<W>, b: Point<W>, c: Point<W>): boolean =>
  (a.x === b.x && b.x === c.x) || (a.y === b.y && b.y === c.y);

/**
 * The vertices of a path routed between moved ends, joined back to the ports `from` and
 * `to`. A port replaces its moved point when the path runs on along the same line, else it
 * is added before it.
 */
export function joinPorts(
  points: readonly Point<W>[],
  from: Point<W>,
  to: Point<W>,
): Point<W>[] {
  const out = [...points];
  const join = (port: Point<W>, at: number, next: number, front: boolean) => {
    const moved = out[at];
    if (!moved || (moved.x === port.x && moved.y === port.y)) return;
    const after = out[next];
    if (after && sameLine(port, moved, after)) out[at] = port;
    else if (front) out.unshift(port);
    else out.push(port);
  };
  join(from, 0, 1, true);
  join(to, out.length - 1, out.length - 2, false);
  return out;
}
