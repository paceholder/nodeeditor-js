/**
 * Group frame painting, shared by the scene layer and the move preview.
 *
 * Frames are painted in document order, beneath connections and nodes, in world space. A
 * painter with a legend gets a second pass above the connections and beneath the nodes,
 * for the title and icons (`part: "legend"`).
 * The painter is app code: every call is isolated, its saved state is always restored
 * and an error goes to `fault` while the other frames still paint.
 */

import {
  type GroupFrameMetrics,
  type GroupRecord,
  groupLockBox,
  groupPinBox,
  groupTitleStrip,
  type Rect,
} from "../../../core/index.js";
import { rethrowLater } from "../../platform/rethrow-later.js";
import { type PaintFrame, setMatrix, sizeUnit } from "../primitives/frame.js";
import type { GroupFramePainter } from "../registries/painter-types.js";
import { resolveGroupStyle } from "../theme/resolve-style.js";
import { detailPolicy, visibleTargets } from "./level-of-detail.js";
import type { PaintFault } from "./painter-faults.js";

export interface GroupFrameItem {
  readonly record: GroupRecord;
  readonly frame: Rect<"world">;
  /** A dragged node will join this group on drop. */
  readonly joinTarget?: boolean;
}

export interface GroupLayerDeps {
  readonly painter: GroupFramePainter;
  readonly metrics: GroupFrameMetrics;
  readonly state: {
    isSelected(id: string): boolean;
    isHovered(id: string): boolean;
    isUnconfirmed?(id: string): boolean;
    isEditing?(id: string): boolean;
  };
  readonly fault?: PaintFault;
}

/** Which pass of the frame painter to run: the frame itself, or its title and icons. */
export type GroupFramePart = "frame" | "legend";

export function paintGroupFrames(
  ctx: CanvasRenderingContext2D,
  deps: GroupLayerDeps,
  frame: PaintFrame,
  items: readonly GroupFrameItem[],
  part: GroupFramePart = "frame",
): void {
  const { painter } = deps;
  const paint = part === "frame" ? painter.paint : painter.paintLegend;
  if (items.length === 0 || !paint) return;
  const zoom = frame.viewport.zoom;
  const detail = detailPolicy(zoom, frame.theme);
  const icons = visibleTargets(zoom, frame.theme).groupIcons;
  const unit = sizeUnit(frame.theme, zoom);
  const fault = deps.fault ?? rethrowLater;
  setMatrix(ctx, frame.worldToDevice);
  for (const item of items) {
    const { record } = item;
    ctx.save();
    try {
      paint.call(painter, ctx, {
        group: record,
        frame: item.frame,
        titleStrip: groupTitleStrip(item.frame, deps.metrics),
        lockBox: groupLockBox(item.frame, deps.metrics, zoom),
        pinBox: groupPinBox(item.frame, deps.metrics, zoom),
        style: resolveGroupStyle(frame.theme, record.style),
        theme: frame.theme,
        detail,
        icons,
        unit,
        px: 1 / zoom,
        state: {
          selected: deps.state.isSelected(record.id),
          hovered: deps.state.isHovered(record.id),
          joinTarget: item.joinTarget === true,
          unconfirmed: deps.state.isUnconfirmed?.(record.id) === true,
          editing: deps.state.isEditing?.(record.id) === true,
        },
      });
    } catch (error) {
      fault(error, record.id);
    } finally {
      ctx.restore();
    }
  }
}
