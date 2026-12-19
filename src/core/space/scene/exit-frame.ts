/**
 * Which group frame a connection leaves at one end: the frame of the end's group when the
 * other end is not in that group. The scene and the previews state this fact on each route
 * end; what a wire does about it is up to its router.
 */
import type { GroupId } from "../../base/ids/ids.js";
import type { Rect } from "../geometry/spaces.js";

/**
 * The frame of `group` when `otherGroup` differs, else undefined. `otherGroup` is
 * undefined for an end in no group and for a loose end outside the frame.
 */
export function exitFrame(
  group: GroupId | undefined,
  otherGroup: GroupId | undefined,
  frameOf: (group: GroupId) => Rect<"world"> | undefined,
): Rect<"world"> | undefined {
  return group === undefined || group === otherGroup
    ? undefined
    : frameOf(group);
}
