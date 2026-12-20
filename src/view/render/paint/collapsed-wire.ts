/**
 * A connection whose two ends lie on the same point: no wire is drawn, in any style and at any
 * zoom, and a joint mark takes its place: the glyphs of both ports, drawn as connected and filled
 * with the colour of the connection's kind, so two joined ports look different from two that only
 * touch and an app's own glyph keeps its shape. A selected one has a selection outline around the
 * mark, in the ports' shape. The scene entry is untouched, so the spatial index sees an ordinary
 * connection and the wire is back as soon as the ends part; picking finds it at its ends only.
 *
 * The mark belongs on top of the two ports it joins and beneath any node stacked above them,
 * so it is drawn right after the upper one of its two nodes.
 */
import {
  type ConnectionEntry,
  type Endpoint,
  endsCoincide,
  type NodeEntry,
  type NodeId,
} from "../../../core/index.js";
import { type PaintFrame, setMatrix } from "../primitives/frame.js";
import { tracePortShape } from "../primitives/port-mark.js";
import { resolveConnectionStyle } from "../theme/resolve-style.js";
import { type PortReader, shapeOfPair } from "./pair-outline.js";
import type { PortPainter } from "./port-layer.js";

const isCollapsed = ({ path }: ConnectionEntry): boolean =>
  path !== undefined && endsCoincide(path);

export interface SplitConnections {
  /** Connections drawn as wires, in the order given. */
  readonly wires: readonly ConnectionEntry[];
  /** Connections whose ends coincide, in the order given. */
  readonly joined: readonly ConnectionEntry[];
}

const NONE: readonly ConnectionEntry[] = [];

export function splitCollapsed(
  connections: readonly ConnectionEntry[],
): SplitConnections {
  // The usual case allocates nothing.
  if (!connections.some(isCollapsed))
    return { wires: connections, joined: NONE };
  return {
    wires: connections.filter((e) => !isCollapsed(e)),
    joined: connections.filter(isCollapsed),
  };
}

export interface JointDeps {
  /** The nodes being painted, in paint order. */
  readonly nodes: readonly NodeEntry[];
  /** A node that is not among them (outside the view). */
  readonly nodeOf: (id: NodeId) => NodeEntry | undefined;
  /** Each node is painted with its ports, so a joint belongs right after its upper node. */
  readonly perNode: boolean;
  readonly isSelected: (id: string) => boolean;
  readonly reader: PortReader;
  /** Draws the ports; absent where they are hidden: no mark then, only a selection outline. */
  readonly ports: PortPainter | undefined;
  /** World units per line unit (`sizeUnit`). */
  readonly unit: number;
}

export interface JointPainter {
  /** The joints whose upper node is this one. Call it once the node is fully drawn. */
  afterNode(e: NodeEntry): void;
  /** Every joint not drawn yet. Call it after all the layers. */
  rest(): void;
}

/** `undefined` when no connection is joined, so an ordinary frame pays nothing. */
export function createJointPainter(
  ctx: CanvasRenderingContext2D,
  frame: PaintFrame,
  joined: readonly ConnectionEntry[],
  deps: JointDeps,
): JointPainter | undefined {
  if (joined.length === 0) return undefined;
  const order = new Map(deps.nodes.map((n, i) => [n.id, i]));
  const rank = (end: Endpoint): number => order.get(end.node) ?? -1;
  const byNode = new Map<string, ConnectionEntry[]>();
  const rest: ConnectionEntry[] = [];
  for (const e of joined) {
    const upper = upperLast(e, rank)[1];
    if (!deps.perNode || rank(upper) < 0) {
      rest.push(e);
      continue;
    }
    const list = byNode.get(upper.node);
    if (list) list.push(e);
    else byNode.set(upper.node, [e]);
  }
  const draw = (list: readonly ConnectionEntry[]): void => {
    for (const e of list) {
      if (deps.ports) {
        const { connectionColor } = resolveConnectionStyle(
          frame.theme,
          e.record,
        );
        for (const end of upperLast(e, rank)) {
          const node = deps.nodes[rank(end)] ?? deps.nodeOf(end.node);
          if (node) deps.ports.filled(node, end.port, connectionColor);
        }
      }
      // Like every selection, the outline is shown at every zoom.
      if (deps.isSelected(e.id)) drawOutline(ctx, frame, e, deps);
    }
  };
  return {
    afterNode(e) {
      const list = byNode.get(e.id);
      if (!list) return;
      byNode.delete(e.id);
      draw(list);
    },
    rest() {
      const left = [...byNode.values()].flat();
      byNode.clear();
      if (left.length + rest.length > 0) draw([...left, ...rest]);
    },
  };
}

/** The two ends, that of the node painted later last. */
function upperLast(
  e: ConnectionEntry,
  rank: (end: Endpoint) => number,
): readonly [Endpoint, Endpoint] {
  const [first, second] = e.record.ends;
  return rank(first) > rank(second) ? [second, first] : [first, second];
}

/** Context transform: any; unchanged on return. */
function drawOutline(
  ctx: CanvasRenderingContext2D,
  frame: PaintFrame,
  e: ConnectionEntry,
  { reader, unit }: Pick<JointDeps, "reader" | "unit">,
): void {
  const [first, second] = e.record.ends;
  const shape = shapeOfPair(frame.theme, reader, {
    a: first.port,
    b: second.port,
  });
  if (!e.path || !shape) return;
  const w = frame.theme.selectionWidth * unit;
  ctx.save();
  setMatrix(ctx, frame.worldToDevice);
  ctx.setLineDash([]);
  tracePortShape(ctx, e.path.p0, shape.radius * unit + w, shape.square);
  ctx.lineWidth = w;
  ctx.strokeStyle = frame.theme.selectionColor;
  ctx.stroke();
  ctx.restore();
}
