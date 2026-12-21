/**
 * Move preview painter (D6): ghosts of the moved nodes and their incident
 * connections at the drag offset, drawn on the interaction layer with the same painters
 * as the scene, and the frames of the groups the move touches as they will be after the
 * drop. The wires of pairs joined by this drag are drawn like those the moved nodes have, so
 * pulling a joined node away shows the connection the release makes. Selected nodes that stay in
 * place are not drawn here: the scene layer marks them with a padlock (`ItemState.isBlocked`).
 * The scene layer skips the moved entities while this preview is active, so a pointer move
 * repaints this layer only. Context starts in world space.
 */
import {
  type GeometryScene,
  type GraphReader,
  type NodeEntry,
  type RouterRegistry,
  translateNodeEntry,
} from "../../../../core/index.js";
import type { PaintFrame } from "../../primitives/frame.js";
import { paintGroupFrames } from "../group-layer.js";
import { paintEntries, type SceneLayerDeps } from "../scene-layer.js";
import { paintHeldPairs } from "./held-pairs.js";
import { joinedWires, withProposals } from "./joined-wires.js";
import { previewGroups } from "./preview-groups.js";
import type { ToolPreview } from "./preview-types.js";
import { paintSnapMarks } from "./snap-marks.js";

type MovePreview = Extract<ToolPreview, { kind: "move" }>;

const GHOST_ALPHA = 0.75;

export interface MovePreviewDeps extends SceneLayerDeps {
  readonly reader: GraphReader;
  readonly scene: GeometryScene;
  readonly routers: RouterRegistry;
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
    if (e) moved.set(id, translateNodeEntry(e, dx, dy));
  }
  const joined = preview.joined ?? [];
  const wires = joinedWires(joined);
  const { frames, connections } = previewGroups(
    preview.groups ?? [],
    moved,
    deps,
    wires,
  );
  const groupDeps = {
    painter: deps.painters.group.get(),
    metrics: deps.scene.groupMetrics,
    state: deps.state,
    ...(deps.fault ? { fault: deps.fault } : {}),
  };
  paintGroupFrames(ctx, groupDeps, frame, frames);
  ctx.save();
  ctx.globalAlpha = GHOST_ALPHA;
  // The legends above the ghost wires, at full strength like the frames.
  const drawn = withProposals(deps, wires);
  paintEntries(ctx, drawn, frame, [...moved.values()], connections, () => {
    ctx.save();
    ctx.globalAlpha = 1;
    paintGroupFrames(ctx, groupDeps, frame, frames, "legend");
    ctx.restore();
  });
  ctx.restore();
  paintSnapMarks(ctx, deps.reader, frame, preview);
  const touching = joined.filter((p) => p.touching);
  if (touching.length > 0)
    paintHeldPairs(ctx, deps, frame, { pairs: touching, confirmed: true });
  if (preview.held)
    paintHeldPairs(ctx, deps, frame, {
      pairs: preview.held,
      confirmed: false,
      ...(preview.heldProgress === undefined
        ? {}
        : { progress: preview.heldProgress }),
    });
}
