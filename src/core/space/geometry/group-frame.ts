/**
 * Frame of a group, derived from its members.
 *
 * A group stores no rectangle: the frame is the union of the members' body bounds, grown
 * by the same padding on every side. The title strip is a band centred on the frame's top
 * edge, half outside it, so the title sits on the border line and adds nothing to the
 * padding. The lock and pin boxes sit on that edge at the right and keep a constant size
 * on screen, so they take the zoom.
 */
import {
  rectBottom,
  rectContainsPoint,
  rectRight,
  unionRects,
} from "./rect.js";
import { isFiniteRect, type Point, type Rect, rect } from "./spaces.js";

type W = "world";

export interface GroupFrameMetrics {
  /** Space between the members and the frame's edge, world units. */
  readonly padding: number;
  /** Height of the title strip, a band centred on the frame's top edge, world units. */
  readonly titleHeight: number;
  /** Side of the lock icon's pointer target, CSS pixels. */
  readonly lockSizePx: number;
  /** Gap between the lock target and the frame's corner, CSS pixels. */
  readonly lockInsetPx: number;
}

export const DEFAULT_GROUP_FRAME_METRICS: GroupFrameMetrics = {
  padding: 16,
  titleHeight: 20,
  lockSizePx: 16,
  lockInsetPx: 4,
};

/** Which part of a frame a point is on. The interior is not a part. */
export type GroupFramePart = "lock" | "pin" | "title" | "border";

/** The frame around `members`, or undefined for no members or non-finite bounds. */
export function groupFrame(
  members: readonly Rect<W>[],
  metrics: GroupFrameMetrics,
): Rect<W> | undefined {
  const first = members[0];
  if (!first) return undefined;
  const content = members.slice(1).reduce(unionRects, first);
  const frame = rect<W>(
    content.x - metrics.padding,
    content.y - metrics.padding,
    content.w + 2 * metrics.padding,
    content.h + 2 * metrics.padding,
  );
  return isFiniteRect(frame) ? frame : undefined;
}

export function groupTitleStrip(
  frame: Rect<W>,
  metrics: GroupFrameMetrics,
): Rect<W> {
  return rect<W>(
    frame.x,
    frame.y - metrics.titleHeight / 2,
    frame.w,
    metrics.titleHeight,
  );
}

/** What a frame paints: the frame and the outer half of its title strip. */
export function groupPaintedBounds(
  frame: Rect<W>,
  metrics: GroupFrameMetrics,
): Rect<W> {
  return unionRects(frame, groupTitleStrip(frame, metrics));
}

/** The lock icon's box at `zoom`: a square of constant screen size centred on the top edge, at the right. */
export function groupLockBox(
  frame: Rect<W>,
  metrics: GroupFrameMetrics,
  zoom: number,
): Rect<W> {
  const side = metrics.lockSizePx / zoom;
  const inset = metrics.lockInsetPx / zoom;
  const right = rectRight(frame) - Math.max(inset, groupCornerRoom(metrics));
  return rect<W>(right - side, frame.y - side / 2, side, side);
}

/** Room the top-edge items keep from the frame's corners: the padding, so they clear the rounded corner. */
function groupCornerRoom(metrics: GroupFrameMetrics): number {
  return metrics.padding / 2;
}

/** The pin icon's box at `zoom`: the same size as the lock's, just left of it. */
export function groupPinBox(
  frame: Rect<W>,
  metrics: GroupFrameMetrics,
  zoom: number,
): Rect<W> {
  const lock = groupLockBox(frame, metrics, zoom);
  const gap = metrics.lockInsetPx / zoom;
  return rect<W>(lock.x - gap - lock.w, lock.y, lock.w, lock.h);
}

/**
 * The part of `frame` under `point`: the lock box or the pin box (only when `icons`), else
 * the title strip, else the border (a band of `tolerance` world units on both sides of the
 * outline). A point in the interior hits nothing, so a press there behaves as on empty canvas.
 */
export function groupFramePartAt(
  frame: Rect<W>,
  metrics: GroupFrameMetrics,
  point: Point<W>,
  zoom: number,
  tolerance: number,
  icons: boolean,
): GroupFramePart | undefined {
  if (icons) {
    if (rectContainsPoint(groupLockBox(frame, metrics, zoom), point))
      return "lock";
    if (rectContainsPoint(groupPinBox(frame, metrics, zoom), point))
      return "pin";
  }
  if (rectContainsPoint(groupTitleStrip(frame, metrics), point)) return "title";
  const outer = rect<W>(
    frame.x - tolerance,
    frame.y - tolerance,
    frame.w + 2 * tolerance,
    frame.h + 2 * tolerance,
  );
  if (!rectContainsPoint(outer, point)) return undefined;
  const nearEdge =
    point.x - frame.x <= tolerance ||
    rectRight(frame) - point.x <= tolerance ||
    point.y - frame.y <= tolerance ||
    rectBottom(frame) - point.y <= tolerance;
  return nearEdge ? "border" : undefined;
}
