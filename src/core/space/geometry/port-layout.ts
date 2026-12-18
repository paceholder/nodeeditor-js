/**
 * Port placement helpers shared by the presets and the placeholder geometry.
 *
 * Side assignment comes from model order alone: ports alternate between the two sides,
 * starting with the first (left, or top when vertical). Ports on one side keep model order.
 * Nothing here reads a port's signature.
 */
import type { PortPlacement, PortRecord } from "../../data/model/records.js";
import { DEFAULT_CAPTURE_RADIUS_PX, type PortAnchor } from "./node-geometry.js";
import {
  normalizeDegrees,
  orientationVector,
  sideOrientation,
} from "./orientation.js";
import type { Point, Rect } from "./spaces.js";

export type Side = "left" | "right" | "top" | "bottom";
/** How a card lays out its ports: on the left and right, or on the top and bottom. */
export type CardLayout = "horizontal" | "vertical";

type L = "local";

export function sideNormal(side: Side): Point<L> {
  switch (side) {
    case "left":
      return { x: -1, y: 0 };
    case "right":
      return { x: 1, y: 0 };
    case "top":
      return { x: 0, y: -1 };
    case "bottom":
      return { x: 0, y: 1 };
  }
}

/** Alternate ports between the two sides in model order, starting with the first. */
export function assignSides(ports: readonly PortRecord[]): {
  readonly first: PortRecord[];
  readonly second: PortRecord[];
} {
  const first: PortRecord[] = [];
  const second: PortRecord[] = [];
  ports.forEach((port, i) => {
    (i % 2 === 0 ? first : second).push(port);
  });
  return { first, second };
}

export function sidesFor(layout: CardLayout): readonly [Side, Side] {
  return layout === "horizontal" ? ["left", "right"] : ["top", "bottom"];
}

/** Point on `side` of `body`; `fraction` in [0, 1] runs along the side. */
export function pointOnSide(
  side: Side,
  body: Rect<L>,
  fraction: number,
): Point<L> {
  switch (side) {
    case "left":
      return { x: body.x, y: body.y + body.h * fraction };
    case "right":
      return { x: body.x + body.w, y: body.y + body.h * fraction };
    case "top":
      return { x: body.x + body.w * fraction, y: body.y };
    case "bottom":
      return { x: body.x + body.w * fraction, y: body.y + body.h };
  }
}

/** The body edge nearest to `p` (ties: left, right, top, bottom). */
export function nearestEdge(body: Rect<L>, p: Point<L>): Side {
  const dist: readonly [Side, number][] = [
    ["left", Math.abs(p.x - body.x)],
    ["right", Math.abs(body.x + body.w - p.x)],
    ["top", Math.abs(p.y - body.y)],
    ["bottom", Math.abs(body.y + body.h - p.y)],
  ];
  let best = dist[0] as readonly [Side, number];
  for (const d of dist) if (d[1] < best[1]) best = d;
  return best[0];
}

/** Anchor on `side` at `position`, facing out of that side. */
export function sideAnchor(
  port: PortRecord,
  side: Side,
  position: Point<L>,
  captureRadiusPx: number,
): PortAnchor {
  return {
    portId: port.id,
    position,
    normal: sideNormal(side),
    orientation: sideOrientation(side),
    captureRadiusPx,
  };
}

/**
 * Anchor from a per-port or type-level placement (fractions of the unrotated body box).
 * Without an orientation the port faces out of the body edge nearest its point.
 */
export function anchorFromPlacement(
  port: PortRecord,
  placement: PortPlacement,
  body: Rect<L>,
  captureRadiusPx: number = DEFAULT_CAPTURE_RADIUS_PX,
): PortAnchor {
  const position: Point<L> = {
    x: body.x + placement.x * body.w,
    y: body.y + placement.y * body.h,
  };
  const given = placement.orientation;
  if (given === undefined || !Number.isFinite(given)) {
    return sideAnchor(
      port,
      nearestEdge(body, position),
      position,
      captureRadiusPx,
    );
  }
  const orientation = normalizeDegrees(given);
  const normal = orientationVector(orientation);
  return {
    portId: port.id,
    position,
    normal: { x: normal.x, y: normal.y },
    orientation,
    captureRadiusPx,
  };
}

/** Evenly spaced anchors along the two sides, the ports alternating in model order. */
export function evenAnchors(
  ports: readonly PortRecord[],
  body: Rect<L>,
  layout: CardLayout,
  captureRadiusPx: number = DEFAULT_CAPTURE_RADIUS_PX,
): Map<string, PortAnchor> {
  const { first, second } = assignSides(ports);
  const [sideA, sideB] = sidesFor(layout);
  const out = new Map<string, PortAnchor>();
  const place = (list: PortRecord[], side: Side): void => {
    list.forEach((port, i) => {
      const position = pointOnSide(side, body, (i + 1) / (list.length + 1));
      out.set(port.id, sideAnchor(port, side, position, captureRadiusPx));
    });
  };
  place(first, sideA);
  place(second, sideB);
  return out;
}
