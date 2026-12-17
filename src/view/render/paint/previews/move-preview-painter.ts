/**
 * Move preview painter (D6): ghosts of the moved nodes and their incident
 * connections at the drag offset, drawn on the interaction layer with the same painters
 * as the scene, and the frames of the groups the move touches as they will be after the
 * drop. Selected nodes that stay in place are not drawn here: the scene layer marks them
 * with a padlock badge (`ViewState.isBlocked`). The scene layer skips the moved entities
 * while this preview is active, so a pointer move repaints this layer only. Context starts
 * in world space.
 */
import {
  affine,
  compose,
  type GeometryScene,
  type GraphReader,
  groupFrame,
  type NodeEntry,
  type Rect,
  type RouteRegistry,
  type WorldAnchor,
} from "../../../../core/index.js";
import type { PaintFrame } from "../../primitives/frame.js";
import { type GroupFrameItem, paintGroupFrames } from "../group-layer.js";
import { paintEntries, type SceneLayerDeps } from "../scene-layer.js";
import { ghostConnections } from "./ghost-entries.js";
import type { ToolPreview } from "./preview-types.js";
import { paintSnapMarks } from "./snap-marks.js";

type MovePreview = Extract<ToolPreview, { kind: "move" }>;

const GHOST_ALPHA = 0.75;

export interface MovePreviewDeps extends SceneLayerDeps {
  readonly reader: GraphReader;
  readonly scene: GeometryScene;
  readonly routes: RouteRegistry;
}

function shiftNode(e: NodeEntry, dx: number, dy: number): NodeEntry {
  const move = affine<"world", "world">(1, 0, 0, 1, dx, dy);
  const back = affine<"world", "world">(1, 0, 0, 1, -dx, -dy);
  const shift = (r: Rect<"world">): Rect<"world"> => ({
    ...r,
    x: r.x + dx,
    y: r.y + dy,
  });
  // Every world box moves with the transform: routers read the body box, and the
  // overview level draws nodes as their hit boxes.
  return {
    ...e,
    toWorld: compose(move, e.toWorld),
    toLocal: compose(e.toLocal, back),
    bodyBounds: shift(e.bodyBounds),
    hitBounds: shift(e.hitBounds),
    paintedBounds: shift(e.paintedBounds),
    indexBounds: shift(e.indexBounds),
    anchors: e.anchors.map(
      (a): WorldAnchor => ({
        ...a,
        position: { x: a.position.x + dx, y: a.position.y + dy },
      }),
    ),
  };
}

export function paintMovePreview(
  ctx: CanvasRenderingContext2D,
  deps: MovePreviewDeps,
  frame: PaintFrame,
  preview: MovePreview,
): void {
  const { x: dx, y: dy } = preview.offset;
  const moved = new Map<string, NodeEntry>();
  for (const id of preview.moving) {
    const e = deps.scene.node(id);
    if (e) moved.set(id, shiftNode(e, dx, dy));
  }
  const frames: GroupFrameItem[] = [];
  for (const framePreview of preview.groups ?? []) {
    const record = deps.reader.getGroup(framePreview.group);
    const bounds = framePreview.members.flatMap((id): Rect<"world">[] => {
      const e = moved.get(id) ?? deps.scene.node(id);
      return e ? [e.bodyBounds] : [];
    });
    const rect = groupFrame(bounds, deps.scene.groupMetrics);
    if (record && rect)
      frames.push({ record, frame: rect, joinTarget: framePreview.joining });
  }
  paintGroupFrames(
    ctx,
    {
      painter: deps.painters.group.get(),
      metrics: deps.scene.groupMetrics,
      state: deps.state,
      ...(deps.fault ? { fault: deps.fault } : {}),
    },
    frame,
    frames,
  );
  const connections = ghostConnections(moved, deps);
  ctx.save();
  ctx.globalAlpha = GHOST_ALPHA;
  paintEntries(ctx, deps, frame, [...moved.values()], connections);
  ctx.restore();
  paintSnapMarks(ctx, frame, preview);
}
