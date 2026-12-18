/**
 * Card geometry preset.
 *
 * A title bar of `titleHeight` sits at the top of the body. A port with a placement of its
 * own sits at that point of the whole card, title bar included. The other ports, in
 * horizontal layout, occupy rows below the title bar, alternating between the left and
 * right edges in model order (left first), each side in model port order. Vertical layout
 * alternates them between the top and bottom edges, evenly spaced. Painted bounds add `labelMargin`
 * because core does no text measurement; the hit shape is the body only.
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
  assignSides,
  type Orientation,
  pointOnSide,
  type Side,
  sideAnchor,
  sidesFor,
} from "../port-layout.js";
import { inflateRect } from "../rect.js";
import { rectShape } from "../shapes.js";
import { bodyOf } from "./image-symbol-geometry.js";

export interface CardOptions {
  readonly layout?: Orientation;
  readonly titleHeight?: number;
  readonly rowPitch?: number;
  readonly labelMargin?: number;
  readonly captureRadiusPx?: number;
}

export function createCardGeometry(options: CardOptions = {}): NodeGeometry {
  const layout = options.layout ?? "horizontal";
  const titleHeight = options.titleHeight ?? 28;
  const rowPitch = options.rowPitch ?? 24;
  const labelMargin = options.labelMargin ?? 16;
  const radius = options.captureRadiusPx ?? DEFAULT_CAPTURE_RADIUS_PX;
  return {
    bodyBounds: bodyOf,
    hitShape: (view) => rectShape(bodyOf(view)),
    paintedBounds: (view) => inflateRect(bodyOf(view), labelMargin),
    anchors(view: NodeView): readonly PortAnchor[] {
      const body = bodyOf(view);
      const byId = new Map<string, PortAnchor>();
      const unplaced: PortRecord[] = [];
      for (const port of view.ports) {
        if (port.placement) {
          byId.set(
            port.id,
            anchorFromPlacement(port, port.placement, body, radius),
          );
        } else unplaced.push(port);
      }
      const { first, second } = assignSides(unplaced);
      const [sideA, sideB] = sidesFor(layout);
      const place = (list: readonly PortRecord[], side: Side): void => {
        list.forEach((port, i) => {
          let position = pointOnSide(side, body, (i + 1) / (list.length + 1));
          if (layout === "horizontal") {
            const y = body.y + titleHeight + rowPitch * (i + 0.5);
            position = { x: position.x, y: Math.min(y, body.y + body.h) };
          }
          byId.set(port.id, sideAnchor(port, side, position, radius));
        });
      };
      place(first, sideA);
      place(second, sideB);
      return view.ports.flatMap((p) => {
        const a = byId.get(p.id);
        return a ? [a] : [];
      });
    },
  };
}
