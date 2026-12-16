/**
 * When ports lie above nodes in the layer order, each node is painted together with its own
 * ports, so a node covers the ports of every node painted beneath it. Painting and picking
 * both take that rule from here.
 */

import { applyPoint } from "../geometry/affine.js";
import { shapeContains } from "../geometry/shapes.js";
import type { Point } from "../geometry/spaces.js";
import type { NodeEntry } from "./scene-entries.js";

/** Whether the port layer directly follows the node layer, as it does by default. */
export function portsFollowNodes(layers: readonly string[]): boolean {
  const node = layers.indexOf("node");
  return node >= 0 && layers[node + 1] === "port";
}

/** Whether `point` lies on the body of `node`, edge included. */
export function nodeContains(node: NodeEntry, point: Point<"world">): boolean {
  return shapeContains(node.hitShape, applyPoint(node.toLocal, point));
}

/** World units; far below anything drawn. */
const EDGE = 1e-3;

/**
 * Whether `node` covers a port anchored at `point`. An anchor on the edge is not covered:
 * half of its glyph still shows, as where two nodes only touch.
 */
export function nodeCovers(node: NodeEntry, point: Point<"world">): boolean {
  return [
    { x: point.x - EDGE, y: point.y },
    { x: point.x + EDGE, y: point.y },
    { x: point.x, y: point.y - EDGE },
    { x: point.x, y: point.y + EDGE },
  ].every((p) => nodeContains(node, p as Point<"world">));
}
