/**
 * The callout that puts the answer of the port under a dragged wire's end into words: why it
 * cannot connect, that the backend is still deciding, or that the connection needs a choice.
 * It looks like nothing in the graph: no border, a fill no node uses (`calloutFill`, by
 * default a tint of the text colour over the background), a soft shadow and a small triangle
 * pointing at the port. Text only, in the theme's font family at a fixed screen size: a
 * semibold title and an optional second line, both in `calloutTextColor`.
 * It opens on the side the wire does not come from and moves or flips to stay inside the view.
 * Drawn in viewport space; sizes are CSS pixels.
 */
import type { Point } from "../../../../core/index.js";
import type { PaintFrame } from "../../primitives/frame.js";
import { fontFamilyOf } from "../../theme/derive.js";

const RADIUS = 6;
const POINTER = 6;
/** From the port's centre to the callout's edge. */
const GAP = 16;
const PAD = 12;
/** Height with one line and with two. */
const HEIGHT_ONE = 28;
const HEIGHT_TWO = 44;
/** The callout keeps this far from the view's edges. */
const MARGIN = 4;

export interface CalloutBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** The callout opens below the port (true) or above it. */
  readonly below: boolean;
}

/**
 * Where a callout of width `w` goes for a port at `port` whose wire comes from `from`: on the
 * other side vertically, starting just left of the port, kept inside a `width` x `height` view.
 */
export function placeCallout(
  port: Point<"viewport">,
  from: Point<"viewport"> | undefined,
  w: number,
  width: number,
  height: number,
  h: number = HEIGHT_TWO,
  gap: number = GAP,
): CalloutBox {
  // The wire arrives from above: open below, and the other way round.
  let below = from === undefined || from.y <= port.y;
  const top = (b: boolean) => (b ? port.y + gap : port.y - gap - h);
  const fits = (b: boolean) =>
    top(b) >= MARGIN && top(b) + h <= height - MARGIN;
  if (!fits(below) && fits(!below)) below = !below;
  const x = Math.max(MARGIN, Math.min(port.x - PAD, width - MARGIN - w));
  return { x, y: top(below), w, h, below };
}

/**
 * Draws `title`, and `detail` under it when given, in a callout pointing at `port`, and returns
 * where it is. `clear` moves it at least that far from the port, past another callout.
 */
export function drawPortCallout(
  ctx: CanvasRenderingContext2D,
  title: string,
  detail: string | undefined,
  frame: PaintFrame,
  port: Point<"viewport">,
  from: Point<"viewport"> | undefined,
  clear = 0,
): CalloutBox {
  const { theme } = frame;
  const family = fontFamilyOf(theme.font);
  const titleFont = `600 12px ${family}`;
  const reasonFont = `12px ${family}`;
  ctx.font = titleFont;
  const titleW = ctx.measureText(title).width;
  ctx.font = reasonFont;
  const detailW = detail ? ctx.measureText(detail).width : 0;
  const w = Math.max(titleW, detailW) + 2 * PAD;
  const h = detail ? HEIGHT_TWO : HEIGHT_ONE;
  const box = placeCallout(
    port,
    from,
    w,
    frame.width,
    frame.height,
    h,
    Math.max(GAP, clear),
  );
  // The triangle stays on the box, under or over the port.
  const tipX = Math.max(
    box.x + RADIUS + POINTER,
    Math.min(port.x, box.x + box.w - RADIUS - POINTER),
  );
  const edgeY = box.below ? box.y : box.y + box.h;
  const tipY = box.below ? edgeY - POINTER : edgeY + POINTER;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(box.x, box.y, box.w, box.h, RADIUS);
  ctx.moveTo(tipX - POINTER, edgeY);
  ctx.lineTo(tipX, tipY);
  ctx.lineTo(tipX + POINTER, edgeY);
  ctx.closePath();
  ctx.fillStyle = theme.calloutFill;
  ctx.shadowColor = theme.nodeShadowColor;
  ctx.shadowBlur = 10 * frame.dpr;
  ctx.shadowOffsetY = 3 * frame.dpr;
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.fillStyle = theme.calloutTextColor;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.font = titleFont;
  ctx.fillText(title, box.x + PAD, box.y + 15);
  if (detail) {
    ctx.font = reasonFont;
    ctx.fillText(detail, box.x + PAD, box.y + 31);
  }
  ctx.restore();
  return box;
}
