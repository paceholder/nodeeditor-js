/** The outline a node is drawn with, from its hit shape (node-local space). */
import { roundRectShape, type Shape } from "../../../core/index.js";

/**
 * A plain rectangle is the node's body, which the view draws with rounded corners of
 * `radius` (the node's `nodeRadius`); any other shape is the outline its geometry declares,
 * such as a picture's polygon, and is kept as it is.
 */
export function nodeOutline(hitShape: Shape, radius: number): Shape {
  return hitShape.kind === "rect"
    ? roundRectShape(hitShape.bounds, radius)
    : hitShape;
}
