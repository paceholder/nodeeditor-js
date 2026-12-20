/**
 * Preview host: stores the active tool preview, paints it on the interaction layer, and
 * keeps the scene layer's hidden and blocked sets in step (D6, D8). Setting a preview
 * repaints the interaction layer; the scene repaints only when one of those sets changes
 * (drag start and end), never per pointer move. Previews are never serialized and never
 * reach the model.
 */
import type {
  GeometryScene,
  GraphReader,
  RouterRegistry,
} from "../../../../core/index.js";
import type { InteractionPainters } from "../interaction-painters.js";
import type { SceneLayerDeps } from "../scene-layer.js";
import { paintConnectPreview } from "./connect-preview-painter.js";
import { paintGestureDecorations } from "./gesture-decorations.js";
import { previewedEntityIds } from "./ghost-entries.js";
import { paintMarquee } from "./marquee-painter.js";
import { paintMovePreview } from "./move-preview-painter.js";
import { paintPortAnswers } from "./port-answers.js";
import type { ToolPreview } from "./preview-types.js";
import { paintReconnectPreview } from "./reconnect-preview-painter.js";
import { paintResizePreview } from "./resize-preview-painter.js";
import { paintRoutePreview } from "./route-preview-painter.js";

/**
 * Mutable set of entity IDs the scene layer reads during a gesture: the ones it skips
 * (`isHidden`) and the nodes it marks as blocked (`isBlocked`).
 */
export interface IdSet {
  readonly has: (id: string) => boolean;
  /** Replace the set; returns whether it changed. */
  set(ids: ReadonlySet<string>): boolean;
}

export function createIdSet(): IdSet {
  let ids: ReadonlySet<string> = new Set();
  return {
    has: (id) => ids.has(id),
    set(next) {
      const same = next.size === ids.size && [...next].every((i) => ids.has(i));
      if (same) return false;
      ids = new Set(next);
      return true;
    },
  };
}

export interface PreviewHostEnv {
  readonly interactionPainters: Pick<InteractionPainters, "add" | "invalidate">;
  readonly hidden: IdSet;
  /** Selected nodes the current drag cannot move; the scene layer draws their padlock. */
  readonly blocked: IdSet;
  readonly invalidateScene: () => void;
  /** The user asks for reduced motion: a hold shows a still outline instead of one that fills. */
  readonly reducedMotion?: () => boolean;
  /** Present once the view is bound to a model; absent otherwise (previews then no-op). */
  readonly bound: () =>
    | (Omit<SceneLayerDeps, "reader" | "scene"> & {
        reader: GraphReader;
        scene: GeometryScene;
        routers: RouterRegistry;
      })
    | undefined;
}

export interface PreviewHost {
  set(preview: ToolPreview | null): void;
  current(): ToolPreview | null;
  dispose(): void;
}

/** Entities a preview draws itself, which the scene layer skips (D6, D8). */
function hiddenBy(
  reader: GraphReader,
  preview: ToolPreview | null,
): Set<string> {
  switch (preview?.kind) {
    case "move": {
      const ids = previewedEntityIds(reader, preview.moving);
      // The preview draws these frames as they will be after the drop.
      for (const frame of preview.groups ?? []) ids.add(frame.group);
      return ids;
    }
    case "resize":
      return previewedEntityIds(reader, [preview.node]);
    case "route":
    case "reconnect":
      // The preview draws the wire being moved; the stored one is hidden meanwhile.
      return new Set([preview.connection]);
    default:
      return new Set();
  }
}

/** Nodes a move preview leaves in place, which the scene layer marks as blocked. */
function blockedBy(preview: ToolPreview | null): Set<string> {
  return new Set(preview?.kind === "move" ? preview.locked : []);
}

/** The preview without what only moves. */
function still(preview: ToolPreview | null): ToolPreview | null {
  if (preview?.kind !== "move") return preview;
  const { heldProgress: _moving, ...rest } = preview;
  return rest;
}

export function createPreviewHost(env: PreviewHostEnv): PreviewHost {
  let current: ToolPreview | null = null;
  const remove = env.interactionPainters.add({
    // Below presence (100): remote cursors stay readable over a local gesture.
    order: 10,
    paint(ctx, frame) {
      if (!current) return;
      if (current.kind === "marquee") {
        paintMarquee(ctx, frame, current);
        return;
      }
      const bound = env.bound();
      if (!bound) return;
      switch (current.kind) {
        case "connect":
        case "reconnect": {
          const path =
            current.kind === "connect"
              ? paintConnectPreview(
                  ctx,
                  bound,
                  bound.routers.defaultRouter,
                  frame,
                  current,
                )
              : paintReconnectPreview(
                  ctx,
                  bound,
                  bound.routers.defaultRouter,
                  frame,
                  current,
                );
          paintPortAnswers(ctx, bound, frame, current);
          paintGestureDecorations(ctx, bound, frame, current, path);
          return;
        }
        case "move":
          paintMovePreview(ctx, bound, frame, current);
          return;
        case "resize":
          paintResizePreview(ctx, bound, frame, current);
          return;
        case "route":
          paintRoutePreview(ctx, bound, frame, current);
          return;
      }
    },
  });
  return {
    set(preview) {
      current = env.reducedMotion?.() ? still(preview) : preview;
      const bound = env.bound();
      const ids = bound ? hiddenBy(bound.reader, preview) : new Set<string>();
      // Both sets change at gesture start and end only, so a pointer move repaints the
      // interaction layer alone.
      const hiddenChanged = env.hidden.set(ids);
      const blockedChanged = env.blocked.set(blockedBy(preview));
      if (hiddenChanged || blockedChanged) env.invalidateScene();
      env.interactionPainters.invalidate();
    },
    current: () => current,
    dispose() {
      remove();
      current = null;
    },
  };
}
