/**
 * Card geometry preset.
 *
 * A title bar of `titleHeight` sits at the top of the body. A port with a placement of its
 * own sits at that point of the whole card, title bar included. Every other port goes to
 * the side that the app's `sideOf` names; the ports it leaves out alternate between the
 * two sides of the layout (left and right, or top and bottom when vertical) in model order,
 * starting with the first, counting only those ports. The ports of a side keep model order:
 * on the left and right they occupy rows of `rowPitch` below the title bar, the first row's
 * centre `rowTop` below the bar, so stretching
 * the card never moves them relative to each other; on the top and bottom they spread
 * evenly along the edge. Painted bounds add `labelMargin` because core does no text
 * measurement; the hit shape is the body only. Nothing here reads a port's signature; only
 * the app's `sideOf` may.
 */

import type { PortRecord } from "../../../data/model/records.js";
import {
  DEFAULT_CAPTURE_RADIUS_PX,
  type NodeGeometry,
  type NodeView,
  type PortAnchor,
} from "../node-geometry.js";
import {
  anchorFromPlacement,
  type CardLayout,
  pointOnSide,
  type Side,
  sideAnchor,
  sidesFor,
} from "../port-layout.js";
import { inflateRect } from "../rect.js";
import { rectShape } from "../shapes.js";
import type { Rect } from "../spaces.js";
import { bodyOf } from "./image-symbol-geometry.js";

/**
 * The side of the card for a port without a placement of its own, from the whole port
 * record and its index in the node's port list; undefined leaves the port to the default.
 */
export type CardSideOf = (port: PortRecord, index: number) => Side | undefined;

export interface CardOptions {
  readonly layout?: CardLayout;
  readonly titleHeight?: number;
  readonly rowPitch?: number;
  /** From the title bar to the centre of the first row; default 18. */
  readonly rowTop?: number;
  readonly labelMargin?: number;
  readonly captureRadiusPx?: number;
  /** The app's rule for the side of each port; omitted, every port takes the default. */
  readonly sideOf?: CardSideOf;
}

const SIDES: readonly Side[] = ["left", "right", "top", "bottom"];

export function createCardGeometry(options: CardOptions = {}): NodeGeometry {
  const layout = options.layout ?? "horizontal";
  const titleHeight = options.titleHeight ?? 28;
  const rowPitch = options.rowPitch ?? 24;
  const rowTop = options.rowTop ?? 18;
  const labelMargin = options.labelMargin ?? 16;
  const radius = options.captureRadiusPx ?? DEFAULT_CAPTURE_RADIUS_PX;
  const [firstSide, secondSide] = sidesFor(layout);

  /** Position of the `i`-th of `count` ports on `side`. */
  const slot = (side: Side, body: Rect<"local">, i: number, count: number) => {
    if (side === "left" || side === "right") {
      const y = body.y + titleHeight + rowTop + rowPitch * i;
      const x = pointOnSide(side, body, 0).x;
      return { x, y: Math.min(y, body.y + body.h) };
    }
    return pointOnSide(side, body, (i + 1) / (count + 1));
  };

  return {
    bodyBounds: bodyOf,
    hitShape: (view) => rectShape(bodyOf(view)),
    paintedBounds: (view) => inflateRect(bodyOf(view), labelMargin),
    anchors(view: NodeView): readonly PortAnchor[] {
      const body = bodyOf(view);
      const byId = new Map<string, PortAnchor>();
      const bySide: Record<Side, PortRecord[]> = {
        left: [],
        right: [],
        top: [],
        bottom: [],
      };
      let leftOut = 0;
      view.ports.forEach((port, index) => {
        if (port.placement) {
          byId.set(
            port.id,
            anchorFromPlacement(port, port.placement, body, radius),
          );
          return;
        }
        const named = options.sideOf?.(port, index);
        const side =
          named !== undefined && SIDES.includes(named)
            ? named
            : leftOut++ % 2 === 0
              ? firstSide
              : secondSide;
        bySide[side].push(port);
      });
      for (const side of SIDES) {
        const list = bySide[side];
        list.forEach((port, i) => {
          const position = slot(side, body, i, list.length);
          byId.set(port.id, sideAnchor(port, side, position, radius));
        });
      }
      return view.ports.flatMap((p) => {
        const a = byId.get(p.id);
        return a ? [a] : [];
      });
    },
  };
}
