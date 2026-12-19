/**
 * Ready-made decorations: the status border the default policy draws for a node with a status,
 * and an arrow an app puts at the head of a directed connection. Both are ordinary
 * registrations an app may replace.
 */
import { deepFreeze } from "../../platform/deep-freeze.js";
import { traceShape } from "../primitives/trace-shape.js";
import type {
  ConnectionDecoration,
  ConnectionDecorationInput,
  DecorationPainter,
  DecorationPolicy,
} from "./decoration-types.js";

/** The key of the status border. */
export const STATUS_BORDER = "status-border";
/** The key of the arrow at a connection's head. */
export const ARROW = "arrow";

/** Line width of the status border, CSS pixels with screen-space lines. */
const BORDER_WIDTH = 2;

/**
 * A border on the node's outline: solid in the error colour for an error, dashed in the
 * warning colour for a warning, so the two differ without colour. Shown at every level.
 */
export const statusBorderPainter: DecorationPainter = {
  behavesLike: "always",
  reach: (scale) => BORDER_WIDTH * scale.unit,
  paint(ctx, { place, data, scale }) {
    if (place.kind !== "outline") return;
    const warning = data === "warning";
    const w = BORDER_WIDTH * scale.unit;
    ctx.beginPath();
    traceShape(ctx, place.shape);
    ctx.lineWidth = w;
    ctx.strokeStyle = warning
      ? scale.theme.warningColor
      : scale.theme.errorColor;
    if (warning) ctx.setLineDash([3 * w, 2 * w]);
    ctx.stroke();
  },
};

/** Length of the arrow in connection widths; it is 0.9 of that wide. */
const ARROW_LENGTH = 5;

/** A filled triangle with its tip on the end, in the connection's colour. */
export const arrowPainter: DecorationPainter = {
  behavesLike: "port",
  reach: (scale) => scale.theme.connectionWidth * scale.unit * ARROW_LENGTH,
  span: ({ style, scale }) => style.connectionWidth * scale.unit * ARROW_LENGTH,
  paint(ctx, { place, style, scale }) {
    if (place.kind !== "point") return;
    const len = style.connectionWidth * scale.unit * ARROW_LENGTH;
    const { start: p, direction: d } = place;
    const bx = p.x + d.x * len;
    const by = p.y + d.y * len;
    const half = len * 0.45;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(bx - d.y * half, by + d.x * half);
    ctx.lineTo(bx + d.y * half, by - d.x * half);
    ctx.closePath();
    ctx.fillStyle = style.connectionColor;
    ctx.fill();
  },
};

/**
 * Arrows at the heads of a connection: one at the head of a one-way connection, one at each
 * end of a two-way connection, none on a connection without a direction.
 */
export function arrowsAtHeads(
  input: ConnectionDecorationInput,
): readonly ConnectionDecoration[] {
  const d = input.direction;
  if (!d) return [];
  if (d.way === "one") return [{ key: ARROW, anchor: { end: d.head } }];
  return input.ports.map((p) => ({ key: ARROW, anchor: { end: p.id } }));
}

/** The default policy: a status border on every node with a status, nothing on connections. */
export const defaultDecorations: DecorationPolicy = deepFreeze({
  node: ({ node }) =>
    node.status
      ? [{ key: STATUS_BORDER, anchor: "outline", data: node.status.level }]
      : [],
});
