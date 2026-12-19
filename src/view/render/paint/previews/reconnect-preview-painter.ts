/**
 * Reconnect preview painter: the provisional path from the fixed end, drawn like a connect
 * preview. The stored connection is hidden from the scene layer while the gesture lasts, so
 * this is the only wire on screen. Context starts in world space.
 */
import type {
  ConnectionRouter,
  GeometryScene,
  PathGeometry,
} from "../../../../core/index.js";
import type { PaintFrame } from "../../primitives/frame.js";
import { paintConnectPreview } from "./connect-preview-painter.js";
import type { ToolPreview } from "./preview-types.js";

type ReconnectPreview = Extract<ToolPreview, { kind: "reconnect" }>;

export function paintReconnectPreview(
  ctx: CanvasRenderingContext2D,
  scene: Pick<GeometryScene, "node" | "connection" | "group">,
  router: ConnectionRouter,
  frame: PaintFrame,
  preview: ReconnectPreview,
): PathGeometry | undefined {
  return paintConnectPreview(
    ctx,
    scene,
    router,
    frame,
    {
      kind: "connect",
      source: preview.source,
      pointer: preview.pointer,
      target: preview.target,
      candidates: preview.candidates,
    },
    { id: preview.connection, kind: preview.connectionKind },
  );
}
