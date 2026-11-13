/**
 * Reconnect preview painter: the provisional path from the fixed end, drawn like a connect
 * preview, plus a dashed ring where the detached end was. The stored connection is not
 * hidden (the scene layer still paints it), so the old wire stays visible until the
 * gesture commits. Context starts in world space.
 */
import type {
  ConnectionRouter,
  GeometryScene,
} from "../../../../core/index.js";
import type { PaintFrame } from "../../primitives/frame.js";
import { paintConnectPreview } from "./connect-preview-painter.js";
import { GRIP_DRAW_RADIUS_PX } from "./endpoint-grip.js";
import type { ToolPreview } from "./preview-types.js";

type ReconnectPreview = Extract<ToolPreview, { kind: "reconnect" }>;

export function paintReconnectPreview(
  ctx: CanvasRenderingContext2D,
  scene: Pick<GeometryScene, "node" | "connection">,
  router: ConnectionRouter,
  frame: PaintFrame,
  preview: ReconnectPreview,
): void {
  const unit = 1 / frame.viewport.zoom;
  const record = scene.connection(preview.connection)?.record;
  const detached = record?.[preview.end];
  const anchor = detached
    ? scene.node(detached.node)?.anchors.find((a) => a.portId === detached.port)
    : undefined;
  ctx.save();
  if (anchor) {
    ctx.lineWidth = 1.5 * unit;
    ctx.strokeStyle = frame.theme.selection;
    ctx.setLineDash([3 * unit, 3 * unit]);
    ctx.beginPath();
    ctx.arc(
      anchor.position.x,
      anchor.position.y,
      GRIP_DRAW_RADIUS_PX * unit,
      0,
      Math.PI * 2,
    );
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
  paintConnectPreview(ctx, scene, router, frame, {
    kind: "connect",
    source: preview.source,
    pointer: preview.pointer,
    target: preview.target,
    candidates: preview.candidates,
  });
}
