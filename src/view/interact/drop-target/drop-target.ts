/**
 * The view's drop target. An app that drags content in from outside (a component from its
 * own library tree, say) feeds it the pointer; the view draws the ghost on the interaction
 * layer and, on release, raises one `"drop"` event. It creates nothing itself: the app
 * answers the event with the ordinary create command. View state only: never the model,
 * history or a snapshot.
 */
import type { Point, Rejection } from "../../../core/index.js";
import type { AssetDrawer } from "../../render/assets/asset-types.js";
import type { InteractionPainters } from "../../render/paint/interaction-painters.js";
import {
  type DropGhost,
  paintDropGhost,
} from "../../render/paint/previews/drop-ghost-painter.js";
import { VIEW_LOCKED } from "../lock/view-lock.js";
import type {
  DropEvent,
  DropItem,
  DropResult,
  DropTarget,
} from "./drop-types.js";
import { placeGhost } from "./place-ghost.js";

export interface DropTargetDeps {
  readonly interactionPainters: Pick<InteractionPainters, "add" | "invalidate">;
  /** The asset drawer for the frame being painted. */
  readonly assetsFor: (
    ctx: CanvasRenderingContext2D,
    scale: number,
  ) => AssetDrawer;
  /** The world point under a client position; `undefined` when the pointer is outside the view. */
  readonly worldAt: (
    clientX: number,
    clientY: number,
  ) => Point<"world"> | undefined;
  /** The grid step that applies to the ghost (see `activeGridStep`); `undefined` snaps nothing. */
  readonly gridStep: () => number | undefined;
  readonly locked: () => boolean;
  /**
   * Why the model would refuse creating a node here (of `nodeType` when the item names
   * one); `undefined` when it would not.
   */
  readonly creationRejection: (
    nodeType: string | undefined,
    position: Point<"world">,
  ) => Rejection | undefined;
  readonly emit: (event: DropEvent) => void;
}

export interface DropTargetHandle extends DropTarget {
  /** Whether a ghost is showing: its icon may still be loading, so the layer repaints. */
  active(): boolean;
  /** Clear the ghost and ignore later calls; a lock or the view's disposal ends the drag. */
  end(): void;
  dispose(): void;
}

interface Active {
  readonly item: DropItem;
  readonly position: Point<"world">;
  readonly topLeft: Point<"world">;
  readonly rejection: Rejection | undefined;
}

export function createDropTarget(deps: DropTargetDeps): DropTargetHandle {
  let active: Active | undefined;
  let disposed = false;

  const removePainter = deps.interactionPainters.add({
    // Above the move previews, below remote presence (100).
    order: 20,
    paint(ctx, frame) {
      if (!active) return;
      const { item, topLeft, rejection } = active;
      const ghost: DropGhost = {
        rect: {
          x: topLeft.x,
          y: topLeft.y,
          w: item.size.width,
          h: item.size.height,
        } as DropGhost["rect"],
        refused: rejection !== undefined,
        ...(item.title === undefined ? {} : { title: item.title }),
        ...(item.icon === undefined ? {} : { icon: item.icon }),
      };
      paintDropGhost(
        ctx,
        frame,
        deps.assetsFor(ctx, frame.viewport.zoom * frame.dpr),
        ghost,
      );
    },
  });

  const clear = (): void => {
    if (!active) return;
    active = undefined;
    deps.interactionPainters.invalidate();
  };

  return {
    update(clientX, clientY, item) {
      if (disposed) return { inside: false };
      const pointer = deps.worldAt(clientX, clientY);
      if (!pointer) {
        clear();
        return { inside: false };
      }
      const { topLeft, centre } = placeGhost(
        pointer,
        item.size,
        deps.gridStep(),
      );
      const rejection = deps.locked()
        ? VIEW_LOCKED
        : deps.creationRejection(item.nodeType, centre);
      active = { item, position: centre, topLeft, rejection };
      deps.interactionPainters.invalidate();
      return {
        inside: true,
        position: centre,
        topLeft,
        ...(rejection ? { rejection } : {}),
      } satisfies DropResult;
    },
    release() {
      if (disposed || !active) return;
      const done = active;
      clear();
      if (done.rejection) return;
      deps.emit({
        payload: done.item.payload,
        position: done.position,
        topLeft: done.topLeft,
      });
    },
    cancel() {
      if (!disposed) clear();
    },
    active: () => active !== undefined,
    end: clear,
    dispose() {
      if (disposed) return;
      disposed = true;
      active = undefined;
      removePainter();
    },
  };
}
