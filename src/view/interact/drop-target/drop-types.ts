/**
 * The drop target's public shapes: what an app passes while it drags content in from
 * outside the view, what it gets back, and the `"drop"` event. Never serialized.
 */
import type { Point, Rejection, Size } from "../../../core/index.js";

/** Content dragged in from outside; the app owns the drag source. */
export interface DropItem {
  /** The app's own value. The view never reads it; the `"drop"` event returns it unchanged. */
  readonly payload: unknown;
  /** The node's size in world units: the ghost has this size. */
  readonly size: Size;
  /** Drawn below the ghost. */
  readonly title?: string;
  /** A picture for the ghost: the asset reference the node painter resolves, and its tint. */
  readonly icon?: { readonly asset: string; readonly tint?: string };
  /**
   * The node type a drop would create. With it, `update` also checks that the model may
   * create that type; without it only the view lock is checked.
   */
  readonly nodeType?: string;
}

/** Where a drop at the last position would put the node. */
export interface DropResult {
  /** Whether the pointer is over the view. Outside, no ghost is drawn. */
  readonly inside: boolean;
  /** The node's centre in world units, the position the create command takes. */
  readonly position?: Point<"world">;
  /** The top-left corner of the snapped bounds, in world units. */
  readonly topLeft?: Point<"world">;
  /** Why a drop here would be refused; absent when it would be accepted. */
  readonly rejection?: Rejection;
}

export interface DropEvent {
  readonly payload: unknown;
  /** The node's centre in world units. */
  readonly position: Point<"world">;
  /** The top-left corner of the snapped bounds, in world units. */
  readonly topLeft: Point<"world">;
}

export interface DropTarget {
  /** Call on every pointer move while the content is over the view. */
  update(clientX: number, clientY: number, item: DropItem): DropResult;
  /** The content was dropped: raises one `"drop"` event when the last position was accepted. */
  release(): void;
  /** The drag ended without a drop. Clears the ghost. */
  cancel(): void;
}
