/**
 * The direction a node's own text runs in on screen: its local x axis under the node's
 * transform, turned round when it would read right to left, so text laid along it is never
 * upside down. A card rotated a quarter turn reads top to bottom, as its title does.
 */
import type { Affine2, Point } from "../../../core/index.js";

export function textDirectionOf(
  toWorld: Pick<Affine2, "a" | "b">,
): Point<"world"> {
  const len = Math.hypot(toWorld.a, toWorld.b) || 1;
  const x = toWorld.a / len;
  const y = toWorld.b / len;
  return x < -0.5 ? { x: -x, y: -y } : { x, y };
}
